/**
 * Outreach status and follow-ups on the web: the controls on a person, the People page and the
 * Dashboard strip. The query and mutation hooks are stand-ins.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { personChangedRefusal } from "@myjobhunter/api-client/__tests__/support/personChangedRefusal";
import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { PERSON_MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { formatCalendarDate } from "@myjobhunter/api-client/utils/formatCalendarDate";

interface Read {
  data?: { items: Person[]; total: number };
  isError?: boolean;
  isFetching?: boolean;
}

const list = vi.fn<() => Read>();
const due = vi.fn<() => Read>();
const update = vi.fn<(arg: { id: string; patch: Partial<Person> }) => Promise<Person>>();

vi.mock("@myjobhunter/api-client/store/peopleApi", () => ({
  // A reload that started after the page opened and has ended, as the real query reports one.
  useListPeopleQuery: () => ({ refetch: vi.fn(), startedTimeStamp: Number.MAX_SAFE_INTEGER, ...list() }),
  useListDuePeopleQuery: () => ({ refetch: vi.fn(), ...due() }),
  useUpdatePersonMutation: () => [
    (arg: { id: string; patch: Partial<Person> }) => ({ unwrap: () => update(arg) }),
    { isLoading: false },
  ],
}));

// The import panel under the list has its own tests.
vi.mock("@myjobhunter/api-client/store/linkedinConnectionsApi", () => ({
  useGetLinkedInSummaryQuery: () => ({ data: { count: 0, imported_at: null }, isError: false, refetch: vi.fn() }),
  useImportLinkedInConnectionsMutation: () => [vi.fn(), { isLoading: false }],
  useDeleteLinkedInConnectionsMutation: () => [vi.fn(), { isLoading: false }],
}));

vi.mock("@platform/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@platform/ui")>();
  return { ...actual, showSuccess: vi.fn(), showError: vi.fn(), extractErrorMessage: () => "offline" };
});

import { showError, showSuccess } from "@platform/ui";
import FollowUpsDueStrip from "@/features/dashboard/FollowUpsDueStrip";
import People from "@/pages/People";
import PersonOutreach from "../PersonOutreach";

function person(overrides: Partial<Person> & Pick<Person, "id" | "name">): Person {
  return {
    user_id: "u1",
    company_id: "c1",
    company_name: "Acme",
    application_id: null,
    title: null,
    email: null,
    linkedin_url: null,
    role: null,
    notes: null,
    connection_note: null,
    follow_up_message: null,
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

const SAM = person({ id: "p1", name: "Sam Lee", role: "recruiter", status: "requested", next_follow_up_on: "2026-12-01", follow_up_due: true });
const ADA = person({ id: "p2", name: "Ada Byron" });

function page(path = "/people") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <People />
    </MemoryRouter>,
  );
}

const loaded = (...items: Person[]): Read => ({ data: { items, total: items.length } });

beforeEach(() => {
  vi.clearAllMocks();
  list.mockReturnValue(loaded(SAM, ADA));
  due.mockReturnValue(loaded(SAM));
  update.mockImplementation(async ({ patch }) => ({ ...ADA, ...patch }));
});

describe("PersonOutreach", () => {
  it("changes the status from the menu and says when to follow up", async () => {
    const user = userEvent.setup();
    update.mockResolvedValue({ ...ADA, status: "requested", next_follow_up_on: "2026-12-21" });
    render(<PersonOutreach person={ADA} />);

    await user.click(screen.getByRole("button", { name: MESSAGES.statusLabel("To contact", "Ada Byron") }));
    await user.click(screen.getByRole("menuitemradio", { name: "Requested" }));

    expect(update).toHaveBeenCalledWith({ id: "p2", expectedUpdatedAt: "2026-11-01T00:00:00Z", patch: { status: "requested" } });
    expect(showSuccess).toHaveBeenCalledWith(`Marked requested. Follow up ${formatCalendarDate("2026-12-21")}.`);
  });

  it("marks a follow-up due, and saves or clears its date", async () => {
    const user = userEvent.setup();
    render(<PersonOutreach person={SAM} />);
    const trigger = () => screen.getByRole("button", { name: /Follow-up date for Sam Lee/ });
    expect(trigger()).toHaveTextContent(MESSAGES.due);
    expect(trigger()).toHaveClass("text-destructive");

    await user.click(trigger());
    const input = screen.getByLabelText(MESSAGES.dateLabel);
    await user.clear(input);
    await user.type(input, "2027-01-05");
    await user.click(screen.getByRole("button", { name: MESSAGES.save }));
    expect(update).toHaveBeenLastCalledWith({ id: "p1", expectedUpdatedAt: "2026-11-01T00:00:00Z", patch: { next_follow_up_on: "2027-01-05" } });
    expect(showSuccess).toHaveBeenLastCalledWith(MESSAGES.dateSaved);

    await user.click(trigger());
    await user.click(screen.getByRole("button", { name: MESSAGES.clear }));
    expect(update).toHaveBeenLastCalledWith({ id: "p1", expectedUpdatedAt: "2026-11-01T00:00:00Z", patch: { next_follow_up_on: null } });
    expect(showSuccess).toHaveBeenLastCalledWith(MESSAGES.dateCleared);
  });

  it("keeps the date field open when saving fails", async () => {
    const user = userEvent.setup();
    update.mockRejectedValue(new Error("offline"));
    render(<PersonOutreach person={SAM} />);
    await user.click(screen.getByRole("button", { name: /Follow-up date for Sam Lee/ }));
    await user.click(screen.getByRole("button", { name: MESSAGES.save }));
    expect(showError).toHaveBeenCalledWith(`${MESSAGES.dateFailed}: offline`);
    expect(screen.getByLabelText(MESSAGES.dateLabel)).toHaveValue("2026-12-01");
  });

  it("says the person changed elsewhere when the status change is refused for that", async () => {
    const user = userEvent.setup();
    update.mockRejectedValue(personChangedRefusal({ ...ADA, status: "messaged", updated_at: "2026-12-02T00:00:00.000001Z" }));
    render(<PersonOutreach person={ADA} />);

    await user.click(screen.getByRole("button", { name: MESSAGES.statusLabel("To contact", "Ada Byron") }));
    await user.click(screen.getByRole("menuitemradio", { name: "Requested" }));

    expect(showError).toHaveBeenCalledWith(PERSON_MESSAGES.changedElsewhere);
    expect(showSuccess).not.toHaveBeenCalled();
  });

  it("shows the date as it is now when it was changed elsewhere, and saves again on that version", async () => {
    const user = userEvent.setup();
    const current = { ...SAM, next_follow_up_on: "2027-02-01", updated_at: "2026-12-02T00:00:00.000001Z" };
    update.mockRejectedValueOnce(personChangedRefusal(current));
    render(<PersonOutreach person={SAM} />);
    await user.click(screen.getByRole("button", { name: /Follow-up date for Sam Lee/ }));
    const input = screen.getByLabelText(MESSAGES.dateLabel);
    await user.clear(input);
    await user.type(input, "2027-01-05");
    await user.click(screen.getByRole("button", { name: MESSAGES.save }));

    expect(showError).toHaveBeenCalledWith(PERSON_MESSAGES.changedElsewhere);
    expect(input).toHaveValue("2027-02-01");

    await user.clear(input);
    await user.type(input, "2027-01-05");
    await user.click(screen.getByRole("button", { name: MESSAGES.save }));
    expect(update).toHaveBeenLastCalledWith({ id: "p1", expectedUpdatedAt: current.updated_at, patch: { next_follow_up_on: "2027-01-05" } });
  });

  it("offers no follow-up date once closed", () => {
    render(<PersonOutreach person={person({ id: "p3", name: "Lin", status: "closed" })} />);
    expect(screen.queryByRole("button", { name: /Follow-up date/ })).not.toBeInTheDocument();
  });
});

describe("People page", () => {
  it("opens on Due when someone is, and filters by status", async () => {
    const user = userEvent.setup();
    page();
    const row = within(screen.getByTestId("people-row-p1"));
    expect(row.getByRole("link", { name: "Acme" })).toHaveAttribute("href", "/companies/c1");
    expect(row.getByText("Recruiter")).toBeInTheDocument();
    expect(screen.queryByTestId("people-row-p2")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Due (1)" })).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "To contact (1)" }));
    expect(screen.getByTestId("people-row-p2")).toHaveTextContent(MESSAGES.neverChanged);
    expect(screen.queryByTestId("people-row-p1")).not.toBeInTheDocument();
  });

  it("opens on the first status with someone when no one is due", () => {
    list.mockReturnValue(loaded(ADA));
    page();
    expect(screen.getByRole("button", { name: "To contact (1)" })).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps Due from the Dashboard's link even when no one is", () => {
    list.mockReturnValue(loaded(ADA));
    page("/people?due=1");
    expect(screen.getByText(MESSAGES.nothingDue)).toBeInTheDocument();
  });

  it("has a skeleton, a retry and an empty state", () => {
    list.mockReturnValue({ isFetching: true });
    const loading = page();
    expect(screen.getByRole("status")).toHaveTextContent(MESSAGES.loading);
    loading.unmount();

    list.mockReturnValue({ isError: true });
    const failed = page();
    expect(screen.getByRole("alert")).toHaveTextContent(MESSAGES.loadFailed);
    failed.unmount();

    list.mockReturnValue(loaded());
    page();
    expect(screen.getByText(MESSAGES.noneHeading)).toBeInTheDocument();
  });
});

describe("FollowUpsDueStrip", () => {
  const strip = () =>
    render(
      <MemoryRouter>
        <FollowUpsDueStrip />
      </MemoryRouter>,
    );

  it("links to the people who are due", () => {
    strip();
    expect(screen.getByRole("link", { name: "1 follow-up due today" })).toHaveAttribute("href", "/people?due=1");
  });

  it("is nothing while loading or when no one is due", () => {
    due.mockReturnValue({});
    expect(strip().container).toBeEmptyDOMElement();
    due.mockReturnValue(loaded());
    expect(strip().container).toBeEmptyDOMElement();
  });

  it("says when it couldn't check", () => {
    due.mockReturnValue({ isError: true });
    strip();
    expect(screen.getByRole("alert")).toHaveTextContent(MESSAGES.dueCheckFailed);
  });
});
