/**
 * PeopleSection: the people at a company, on the company page and on an application.
 * The query and mutation hooks are stand-ins that track `isLoading` the way RTK Query does.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { personChangedRefusal } from "@myjobhunter/api-client/__tests__/support/personChangedRefusal";
import { PERSON_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import type { Person } from "@myjobhunter/api-client/types/person/person";

const list = vi.fn<() => { currentData?: { items: Person[] }; isError?: boolean }>();
const createImpl = vi.fn<(arg: unknown) => Promise<unknown>>();
const updateImpl = vi.fn<(arg: unknown) => Promise<unknown>>();
const deleteImpl = vi.fn<(arg: unknown) => Promise<unknown>>();
const getImpl = vi.fn<(id: string) => Promise<unknown>>();

vi.mock("@myjobhunter/api-client/store/peopleApi", async () => {
  const { useState } = await import("react");
  function stateful(impl: (arg: never) => Promise<unknown>) {
    return () => {
      const [isLoading, setIsLoading] = useState(false);
      const trigger = (arg: never) => {
        setIsLoading(true);
        const pending = impl(arg);
        return { unwrap: () => pending.finally(() => setIsLoading(false)) };
      };
      return [trigger, { isLoading, isFetching: isLoading }] as const;
    };
  }
  return {
    useListCompanyPeopleQuery: () => ({ isFetching: false, refetch: vi.fn(), ...list() }),
    useCreatePersonMutation: stateful((arg) => createImpl(arg)),
    useUpdatePersonMutation: stateful((arg) => updateImpl(arg)),
    useDeletePersonMutation: stateful((arg) => deleteImpl(arg)),
    useLazyGetPersonQuery: stateful((id) => getImpl(id)),
  };
});

// No import, so the section of people already known stays away; it has its own tests.
vi.mock("@myjobhunter/api-client/store/linkedinConnectionsApi", () => ({
  useGetLinkedInSummaryQuery: () => ({ data: { count: 0, imported_at: null }, isError: false, refetch: vi.fn() }),
  useListCompanyConnectionsQuery: () => ({}),
}));

vi.mock("@platform/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@platform/ui")>();
  return {
    ...actual,
    showSuccess: vi.fn(),
    showError: vi.fn(),
    extractErrorMessage: (err: unknown) => (err as { message?: string }).message ?? "error",
    Badge: ({ label }: { label: string }) => <span>{label}</span>,
  };
});

vi.mock("@radix-ui/react-dialog", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@radix-ui/react-dialog")>();
  return { ...actual, Portal: ({ children }: { children: React.ReactNode }) => children };
});

import { showError, showSuccess } from "@platform/ui";
import PeopleSection from "../PeopleSection";

function person(overrides: Partial<Person> & Pick<Person, "id">): Person {
  return {
    user_id: "u1",
    company_id: "c1",
    application_id: null,
    name: null,
    title: null,
    email: null,
    linkedin_url: null,
    role: null,
    notes: null,
    connection_note: null,
    follow_up_message: null,
    company_name: "Acme",
    status: "to_contact",
    status_changed_at: null,
    next_follow_up_on: null,
    follow_up_due: false,
    is_first_degree: false,
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
    ...overrides,
  };
}

const SAM = person({
  id: "p1",
  application_id: "a1",
  name: "Sam Lee",
  title: "Staff Engineer",
  role: "alumni",
  notes: "Same university",
  linkedin_url: "https://www.linkedin.com/in/sam/",
});
const ADA = person({ id: "p2", name: "Ada Byron", linkedin_url: "javascript:alert(1)" });

beforeEach(() => {
  vi.clearAllMocks();
  list.mockReturnValue({ currentData: { items: [SAM, ADA] } });
  createImpl.mockResolvedValue({});
  updateImpl.mockResolvedValue({});
  deleteImpl.mockResolvedValue(undefined);
});

describe("PeopleSection", () => {
  it("splits an application's people from the others at the company", () => {
    render(<PeopleSection companyId="c1" companyName="Acme" applicationId="a1" />);
    expect(screen.getByText(MESSAGES.forApplication)).toBeInTheDocument();
    expect(screen.getByText("Others at Acme")).toBeInTheDocument();
    const sam = within(screen.getByTestId("person-p1"));
    expect(sam.getByText("Staff Engineer")).toBeInTheDocument();
    expect(sam.getByText("Alumni")).toBeInTheDocument();
    expect(sam.getByText("Same university")).toHaveClass("line-clamp-2");
    expect(sam.getByRole("link", { name: "Open Sam Lee's LinkedIn profile" })).toHaveAttribute("href", SAM.linkedin_url);
  });

  it("shows an unsafe stored link as text", () => {
    render(<PeopleSection companyId="c1" companyName="Acme" />);
    const ada = within(screen.getByTestId("person-p2"));
    expect(ada.queryByRole("link")).not.toBeInTheDocument();
    expect(ada.getByText("javascript:alert(1)")).toBeInTheDocument();
    expect(screen.queryByText(MESSAGES.forApplication)).not.toBeInTheDocument();
  });

  it("shows a skeleton while loading and a retry when the load fails", () => {
    list.mockReturnValue({});
    const { rerender } = render(<PeopleSection companyId="c1" companyName="Acme" />);
    expect(screen.getByRole("status")).toHaveTextContent(MESSAGES.loading);
    list.mockReturnValue({ isError: true });
    rerender(<PeopleSection companyId="c1" companyName="Acme" />);
    expect(screen.getByRole("alert")).toHaveTextContent(MESSAGES.loadFailed);
    expect(screen.getByRole("button", { name: MESSAGES.retry })).toBeInTheDocument();
  });

  it("adds a person to the application, refusing a blank or non-profile form first", async () => {
    const user = userEvent.setup();
    render(<PeopleSection companyId="c1" companyName="Acme" applicationId="a1" />);
    await user.click(screen.getByRole("button", { name: MESSAGES.add }));
    const dialog = within(screen.getByRole("dialog", { name: MESSAGES.addTitle }));

    await user.click(dialog.getByRole("button", { name: MESSAGES.add }));
    expect(await dialog.findByText("Add a name, an email or a LinkedIn profile")).toBeInTheDocument();
    await user.type(dialog.getByLabelText(MESSAGES.linkedinLabel), "linkedin.com/company/acme");
    await user.click(dialog.getByRole("button", { name: MESSAGES.add }));
    expect(await dialog.findByText(/Enter a LinkedIn profile link/)).toBeInTheDocument();
    expect(createImpl).not.toHaveBeenCalled();

    await user.clear(dialog.getByLabelText(MESSAGES.linkedinLabel));
    await user.type(dialog.getByLabelText(MESSAGES.linkedinLabel), "linkedin.com/in/grace");
    await user.selectOptions(dialog.getByLabelText(MESSAGES.roleLabel), "peer");
    await user.click(dialog.getByRole("button", { name: MESSAGES.add }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(createImpl).toHaveBeenCalledWith({
      company_id: "c1",
      application_id: "a1",
      linkedin_url: "https://linkedin.com/in/grace",
      role: "peer",
    });
    expect(showSuccess).toHaveBeenCalledWith(MESSAGES.added);
  });

  it("offers to open the person who already has that profile", async () => {
    createImpl.mockRejectedValue({
      status: 409,
      data: { detail: { code: "PERSON_ALREADY_SAVED", message: "x", existing_id: "p1" } },
    });
    getImpl.mockResolvedValue(SAM);
    const user = userEvent.setup();
    render(<PeopleSection companyId="c1" companyName="Acme" />);
    await user.click(screen.getByRole("button", { name: MESSAGES.add }));
    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByLabelText(MESSAGES.linkedinLabel), "linkedin.com/in/sam");
    await user.click(dialog.getByRole("button", { name: MESSAGES.add }));

    await user.click(await dialog.findByRole("button", { name: MESSAGES.openExisting }));

    expect(getImpl).toHaveBeenCalledWith("p1");
    const edit = within(await screen.findByRole("dialog", { name: MESSAGES.editTitle }));
    expect(edit.getByLabelText(MESSAGES.nameLabel)).toHaveValue("Sam Lee");
    expect(showError).not.toHaveBeenCalled();
  });

  it("saves only what an edit changed", async () => {
    const user = userEvent.setup();
    render(<PeopleSection companyId="c1" companyName="Acme" />);
    await user.click(screen.getByRole("button", { name: "Edit Sam Lee" }));
    const dialog = within(screen.getByRole("dialog", { name: MESSAGES.editTitle }));
    await user.clear(dialog.getByLabelText(MESSAGES.titleLabel));
    await user.type(dialog.getByLabelText(MESSAGES.notesLabel), " and club");
    await user.click(dialog.getByRole("button", { name: MESSAGES.save }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(updateImpl).toHaveBeenCalledWith({ id: "p1", expectedUpdatedAt: "2026-11-01T00:00:00Z", patch: { title: null, notes: "Same university and club" } });
  });

  it("shows the person as they are now when an edit is refused because they changed elsewhere, and saves again on that version", async () => {
    const current = { ...SAM, title: "Head of Talent", updated_at: "2026-12-02T00:00:00.000001Z" };
    updateImpl.mockRejectedValueOnce(personChangedRefusal(current));
    const user = userEvent.setup();
    render(<PeopleSection companyId="c1" companyName="Acme" />);
    await user.click(screen.getByRole("button", { name: "Edit Sam Lee" }));
    const dialog = within(screen.getByRole("dialog", { name: MESSAGES.editTitle }));
    await user.clear(dialog.getByLabelText(MESSAGES.titleLabel));
    await user.type(dialog.getByLabelText(MESSAGES.titleLabel), "Recruiter II");
    await user.click(dialog.getByRole("button", { name: MESSAGES.save }));

    await waitFor(() => expect(showError).toHaveBeenCalledWith(MESSAGES.changedElsewhere));
    expect(dialog.getByLabelText(MESSAGES.titleLabel)).toHaveValue("Head of Talent");

    await user.type(dialog.getByLabelText(MESSAGES.notesLabel), "!");
    await user.click(dialog.getByRole("button", { name: MESSAGES.save }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(updateImpl).toHaveBeenLastCalledWith({ id: "p1", expectedUpdatedAt: current.updated_at, patch: { notes: `${SAM.notes}!` } });
  });

  it("keeps the form and says why when the save fails", async () => {
    createImpl.mockRejectedValue({
      status: 422,
      message: "nope",
      data: { detail: [{ loc: ["body", "email"], msg: "Not a real address" }] },
    });
    const user = userEvent.setup();
    render(<PeopleSection companyId="c1" companyName="Acme" />);
    await user.click(screen.getByRole("button", { name: MESSAGES.add }));
    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByLabelText(MESSAGES.emailLabel), "g@acme.com");
    await user.click(dialog.getByRole("button", { name: MESSAGES.add }));

    expect(await dialog.findByText("Not a real address")).toBeInTheDocument();
    expect(dialog.getByLabelText(MESSAGES.emailLabel)).toHaveValue("g@acme.com");
    expect(showError).toHaveBeenCalledWith(`${MESSAGES.addFailed}: nope`);
  });

  it("removes a person only after confirming", async () => {
    const user = userEvent.setup();
    render(<PeopleSection companyId="c1" companyName="Acme" />);
    await user.click(screen.getByRole("button", { name: "Remove Sam Lee" }));
    await user.click(screen.getByRole("button", { name: MESSAGES.cancel }));
    expect(deleteImpl).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Remove Sam Lee" }));
    await user.click(screen.getByRole("button", { name: MESSAGES.remove }));
    await waitFor(() => expect(showSuccess).toHaveBeenCalledWith(MESSAGES.removed));
    expect(deleteImpl).toHaveBeenCalledWith({ id: "p1", companyId: "c1" });
  });
});
