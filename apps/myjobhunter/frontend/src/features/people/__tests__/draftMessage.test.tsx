/**
 * The draft dialog: drafting, the counter, saving edits, copying and saying it was sent. The
 * mutations are stand-ins.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { personChangedRefusal } from "@myjobhunter/api-client/__tests__/support/personChangedRefusal";
import { OUTREACH_DRAFT_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import { PERSON_MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import { RATE_LIMITED_MESSAGES } from "@myjobhunter/api-client/constants/rateLimitedMessages";
import type { OutreachDraft } from "@myjobhunter/api-client/types/person/outreach-draft";
import type { Person } from "@myjobhunter/api-client/types/person/person";

const update = vi.fn<(arg: { id: string; patch: Partial<Person> }) => Promise<Person>>();
const draft = vi.fn<(arg: unknown) => Promise<OutreachDraft>>();

vi.mock("@myjobhunter/api-client/store/peopleApi", () => ({
  useUpdatePersonMutation: () => [
    (arg: { id: string; patch: Partial<Person> }) => ({ unwrap: () => update(arg) }),
    { isLoading: false },
  ],
  useDraftPersonMessageMutation: () => [(arg: unknown) => ({ unwrap: () => draft(arg) }), {}],
}));

vi.mock("@platform/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@platform/ui")>();
  return { ...actual, showSuccess: vi.fn(), showError: vi.fn(), extractErrorMessage: () => "The AI service is busy." };
});

import { showError } from "@platform/ui";
import PersonDraftDialog from "../PersonDraftDialog";

let aiEnabled = true;
vi.mock("@/hooks/useAiEnabled", () => ({ useAiEnabled: () => aiEnabled }));

const SAM: Person = {
  id: "p1",
  user_id: "u1",
  company_id: "c1",
  company_name: "Acme",
  application_id: "a1",
  name: "Sam Lee",
  title: null,
  email: null,
  linkedin_url: "https://www.linkedin.com/in/sam-lee/",
  role: "recruiter",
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
};

const onClose = vi.fn();
/** The person as the server holds them: what the dialog was opened on, and every save since. */
let stored: Person = SAM;

function open(person: Partial<Person> = {}) {
  stored = { ...SAM, ...person };
  const user = userEvent.setup();
  // userEvent installs its own clipboard, so the spies go on after it.
  const writeText = vi.spyOn(navigator.clipboard, "writeText");
  const openTab = vi.spyOn(window, "open").mockReturnValue(null);
  render(<PersonDraftDialog person={stored} onClose={onClose} />);
  return { user, writeText, openTab };
}

const note = () => screen.getByRole("textbox", { name: MESSAGES.noteLabel });
const followUp = () => screen.getByRole("textbox", { name: MESSAGES.followUpLabel });
/** A connection note the server wrote and saved, answered with the person as it saved them. */
const drafted = (text: string, saved: Partial<Person> = {}): OutreachDraft => ({
  text,
  length: text.length,
  limit: 200,
  person: { ...SAM, connection_note: text, ...saved, updated_at: "2026-11-02T00:00:00.000001Z" },
});

beforeEach(() => {
  vi.clearAllMocks();
  aiEnabled = true;
  update.mockImplementation(async ({ patch }) => (stored = { ...stored, ...patch }));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("PersonDraftDialog", () => {
  it("offers no Write or Regenerate to a user outside private testing, only the notice", () => {
    aiEnabled = false;
    open({ connection_note: "My own words" });
    expect(screen.queryByRole("button", { name: MESSAGES.regenerate })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: MESSAGES.write })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("AI features are in private testing.");
    expect(note()).toHaveValue("My own words");
  });

  it("shows the count before anything is written, then drafts for the person's application", async () => {
    draft.mockResolvedValue(drafted("Hi Sam"));
    const { user } = open();
    expect(screen.getByText("0 / 200")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: MESSAGES.copy })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: MESSAGES.write }));

    expect(note()).toHaveValue("Hi Sam");
    expect(screen.getByText("6 / 200")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: MESSAGES.regenerate })).toBeEnabled();
    expect(draft).toHaveBeenCalledWith({ id: "p1", request: { kind: "connection_note", application_id: "a1" } });
    expect(update).not.toHaveBeenCalled();
  });

  it("keeps the text and says why when drafting fails", async () => {
    draft.mockRejectedValue({ status: 502 });
    const { user } = open({ connection_note: "My own words" });

    await user.click(screen.getByRole("button", { name: MESSAGES.regenerate }));

    expect(showError).toHaveBeenCalledWith(`${MESSAGES.draftFailed}: The AI service is busy.`);
    expect(note()).toHaveValue("My own words");
    expect(screen.getByRole("button", { name: MESSAGES.regenerate })).toBeEnabled();
  });

  it("names the limit when drafting is rate limited", async () => {
    draft.mockRejectedValue({ status: 429 });
    const { user } = open();
    await user.click(screen.getByRole("button", { name: MESSAGES.write }));
    expect(showError).toHaveBeenCalledWith(RATE_LIMITED_MESSAGES.outreachDraft);
  });

  it("saves an edit on closing, once", async () => {
    const { user } = open();
    await user.type(note(), "Hello");
    await user.click(screen.getByRole("button", { name: MESSAGES.close }));
    expect(onClose).toHaveBeenCalled();
    await vi.waitFor(() => expect(update).toHaveBeenCalledWith({ id: "p1", expectedUpdatedAt: "2026-11-01T00:00:00Z", patch: { connection_note: "Hello" } }));
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("neither saves nor copies a note over the cap", async () => {
    const { user } = open({ connection_note: "x".repeat(200) });
    await user.type(note(), "y");
    await user.tab();
    expect(screen.getByText("201 / 200")).toBeInTheDocument();
    expect(screen.getByText(MESSAGES.noteTooLong)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: MESSAGES.copy })).toBeDisabled();
    expect(screen.getByRole("button", { name: MESSAGES.copyAndOpen })).toBeDisabled();
    expect(update).not.toHaveBeenCalled();
  });

  it("lets a long follow-up be copied", async () => {
    const { user, writeText } = open({ status: "connected", follow_up_message: "x".repeat(600) });
    expect(screen.getByText("600 / 500")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: MESSAGES.copy }));
    expect(writeText).toHaveBeenCalledWith("x".repeat(600));
  });

  it("copies, opens the profile, and only then offers to mark it requested", async () => {
    const { user, writeText, openTab } = open({ connection_note: "Hi Sam" });
    expect(screen.queryByRole("button", { name: MESSAGES.markRequested })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: MESSAGES.copyAndOpen }));

    expect(writeText).toHaveBeenCalledWith("Hi Sam");
    expect(openTab).toHaveBeenCalledWith(SAM.linkedin_url, "_blank", "noopener,noreferrer");
    expect(writeText.mock.invocationCallOrder[0]).toBeLessThan(openTab.mock.invocationCallOrder[0]);
    await user.click(await screen.findByRole("button", { name: MESSAGES.markRequested }));
    expect(update).toHaveBeenCalledWith({ id: "p1", expectedUpdatedAt: "2026-11-01T00:00:00Z", patch: { status: "requested" } });
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("saves after a draft on the version the draft returned", async () => {
    const { user } = open();
    draft.mockResolvedValue(drafted("Hi Sam"));
    await user.click(screen.getByRole("button", { name: MESSAGES.write }));
    await screen.findByDisplayValue("Hi Sam");
    await user.type(note(), "!");
    await user.tab();
    await vi.waitFor(() =>
      expect(update).toHaveBeenCalledWith({ id: "p1", expectedUpdatedAt: "2026-11-02T00:00:00.000001Z", patch: { connection_note: "Hi Sam!" } }),
    );
  });

  it("marks it sent on the version its own save just made", async () => {
    update.mockImplementationOnce(async ({ patch }) => (stored = { ...stored, ...patch, updated_at: "2026-11-03T00:00:00.000001Z" }));
    const { user } = open({ connection_note: "Hi Sam" });
    await user.type(note(), "!");
    await user.click(screen.getByRole("button", { name: MESSAGES.copy }));
    await user.click(await screen.findByRole("button", { name: MESSAGES.markRequested }));
    await vi.waitFor(() =>
      expect(update).toHaveBeenLastCalledWith({ id: "p1", expectedUpdatedAt: "2026-11-03T00:00:00.000001Z", patch: { status: "requested" } }),
    );
    expect(update).toHaveBeenCalledTimes(2);
  });

  it("shows the messages as they are now when a save is refused because they changed elsewhere", async () => {
    update.mockRejectedValueOnce(personChangedRefusal({ ...SAM, connection_note: "From the phone", updated_at: "2026-11-02T00:00:00.000001Z" }));
    const { user } = open({ connection_note: "Hi Sam" });
    await user.type(note(), "!");
    await user.tab();

    await vi.waitFor(() => expect(showError).toHaveBeenCalledWith(PERSON_MESSAGES.changedElsewhere));
    expect(note()).toHaveValue("From the phone");

    await user.type(note(), "!");
    await user.tab();
    await vi.waitFor(() =>
      expect(update).toHaveBeenLastCalledWith({ id: "p1", expectedUpdatedAt: "2026-11-02T00:00:00.000001Z", patch: { connection_note: "From the phone!" } }),
    );
  });

  it("says so, and stays open, when marking sent is refused because they changed elsewhere", async () => {
    update.mockRejectedValueOnce(personChangedRefusal({ ...SAM, status: "requested", updated_at: "2026-11-02T00:00:00.000001Z" }));
    const { user } = open({ connection_note: "Hi Sam" });
    await user.click(screen.getByRole("button", { name: MESSAGES.copy }));
    await user.click(await screen.findByRole("button", { name: MESSAGES.markRequested }));

    await vi.waitFor(() => expect(showError).toHaveBeenCalledWith(PERSON_MESSAGES.changedElsewhere));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("shows a message changed elsewhere that the draft's answer carries, and saves it on the draft's version, not over it", async () => {
    draft.mockResolvedValue(drafted("Hi Sam", { follow_up_message: "From the website" }));
    const { user } = open({ follow_up_message: "Old follow-up" });
    await user.click(screen.getByRole("button", { name: MESSAGES.write }));
    await screen.findByDisplayValue("Hi Sam");

    await user.click(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    expect(followUp()).toHaveValue("From the website");
    await user.type(followUp(), "!");
    await user.tab();

    await vi.waitFor(() =>
      expect(update).toHaveBeenLastCalledWith({ id: "p1", expectedUpdatedAt: "2026-11-02T00:00:00.000001Z", patch: { follow_up_message: "From the website!" } }),
    );
  });

  it("holds a save made while a draft is being written until its answer, then sends it on the draft's version", async () => {
    let answer: (value: OutreachDraft) => void = () => undefined;
    draft.mockReturnValue(new Promise<OutreachDraft>((resolve) => { answer = resolve; }));
    const { user } = open({ status: "connected" });
    await user.click(screen.getByRole("tab", { name: MESSAGES.noteTab }));
    await user.click(screen.getByRole("button", { name: MESSAGES.write }));
    await user.click(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    await user.type(followUp(), "Thanks");
    await user.tab();
    expect(update).not.toHaveBeenCalled();

    answer(drafted("Hi Sam"));

    await vi.waitFor(() =>
      expect(update).toHaveBeenCalledWith({ id: "p1", expectedUpdatedAt: "2026-11-02T00:00:00.000001Z", patch: { follow_up_message: "Thanks" } }),
    );
  });

  it("saves nothing over a follow-up changed elsewhere that a draft brings while a follow-up save waits, and says so", async () => {
    let answer: (value: OutreachDraft) => void = () => undefined;
    draft.mockReturnValue(new Promise<OutreachDraft>((resolve) => { answer = resolve; }));
    const { user } = open({ status: "connected" });
    await user.click(screen.getByRole("tab", { name: MESSAGES.noteTab }));
    await user.click(screen.getByRole("button", { name: MESSAGES.write }));
    await user.click(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    await user.type(followUp(), "Thanks");
    await user.tab();

    answer(drafted("Hi Sam", { follow_up_message: "From the website" }));

    await vi.waitFor(() => expect(showError).toHaveBeenCalledWith(PERSON_MESSAGES.changedElsewhere));
    expect(followUp()).toHaveValue("From the website");
    await user.click(screen.getByRole("button", { name: MESSAGES.close }));
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(update).not.toHaveBeenCalled();
  });

  it("says so when a save's answer brings a follow-up changed elsewhere over one being typed, and saves nothing over it", async () => {
    let answer: (value: Person) => void = () => undefined;
    update.mockImplementationOnce(() => new Promise<Person>((resolve) => { answer = resolve; }));
    const { user } = open({ status: "connected" });
    await user.click(screen.getByRole("tab", { name: MESSAGES.noteTab }));
    await user.type(note(), "Hi");
    await user.click(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    await user.type(followUp(), "Thanks");
    await user.tab();

    answer({ ...SAM, status: "connected", connection_note: "Hi", follow_up_message: "From the website", updated_at: "2026-11-02T00:00:00.000001Z" });

    await vi.waitFor(() => expect(showError).toHaveBeenCalledWith(PERSON_MESSAGES.changedElsewhere));
    expect(followUp()).toHaveValue("From the website");
    await user.click(screen.getByRole("button", { name: MESSAGES.close }));
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("puts a draft over an unsaved note being typed without blaming another device", async () => {
    draft.mockResolvedValue(drafted("Hi Sam"));
    const { user } = open({ connection_note: "x".repeat(200) });
    // Over the cap, so it stays on screen unsaved when the draft is asked for.
    await user.type(note(), "y");

    await user.click(screen.getByRole("button", { name: MESSAGES.regenerate }));

    expect(await screen.findByDisplayValue("Hi Sam")).toBeInTheDocument();
    expect(showError).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("saves nothing over the draft when the message being written loses focus", async () => {
    let answer: (value: OutreachDraft) => void = () => undefined;
    draft.mockReturnValue(new Promise<OutreachDraft>((resolve) => { answer = resolve; }));
    const { user } = open({ connection_note: "Old note" });
    await user.click(screen.getByRole("button", { name: MESSAGES.regenerate }));
    await user.click(note());
    await user.click(screen.getByRole("tab", { name: MESSAGES.followUpTab }));

    answer(drafted("Hi Sam"));

    await user.click(screen.getByRole("tab", { name: MESSAGES.noteTab }));
    expect(await screen.findByDisplayValue("Hi Sam")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: MESSAGES.close }));
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(update).not.toHaveBeenCalled();
    expect(showError).not.toHaveBeenCalled();
  });

  it("has no profile button without a profile link", () => {
    open({ linkedin_url: null });
    expect(screen.queryByRole("button", { name: MESSAGES.copyAndOpen })).not.toBeInTheDocument();
  });
});
