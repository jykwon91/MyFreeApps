/** Writing, editing and copying a message to a person from the People screen, and marking it sent. */
import { FOLLOW_UP_MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { AI_REFUSAL_MESSAGES } from "@myjobhunter/api-client/constants/aiRefusalMessages";
import { CONNECTION_NOTE_MAX_LENGTH } from "@myjobhunter/api-client/constants/outreachDraftLimits";
import { PEOPLE_LIST_ID, PEOPLE_TAG } from "@myjobhunter/api-client/constants/peopleTag";
import { PERSON_MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import { peopleApi } from "@myjobhunter/api-client/store/peopleApi";
import { OUTREACH_DRAFT_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import { RATE_LIMITED_MESSAGES } from "@myjobhunter/api-client/constants/rateLimitedMessages";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { baseApi } from "@platform/core/store/baseApi";
import { DISCARD_MESSAGES, FORM_SHEET_TEST_ID, fontSize, LINK_MESSAGES } from "@platform/mobile";
import { alertButton } from "@platform/mobile/test-support/alertButton";
import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { storeSession, tokens } from "@platform/mobile/test-support/storedSession";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import { AccessibilityInfo, Alert, Dimensions, Linking, StyleSheet } from "react-native";
import { DRAFT_LINE_HEIGHT_RATIO, DRAFT_MAX_SCREEN_SHARE, NOTE_VISIBLE_LINES, PHONE_DRAFT_MESSAGES, REPLACE_EDIT_COPY } from "../src/constants/outreachDraft";
import { PHONE_PEOPLE_MESSAGES as PHONE } from "../src/constants/people";
import { store } from "../src/lib/store";
import { EMPTY_BOARD } from "../test-support/emptyBoard";
import { heldReplies } from "../test-support/heldReplies";
import { applyPersonPatch, nextPersonVersion, patchFields } from "@myjobhunter/api-client/__tests__/support/personPatch";
import { personRecord } from "../test-support/personRecord";
import { renderApp } from "../test-support/renderApp";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-crypto", () => ({ randomUUID: jest.fn(() => "key-1") }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock("@react-native-community/datetimepicker", () => {
  const { View } = jest.requireActual("react-native");
  return { __esModule: true, default: View, DateTimePickerAndroid: { open: jest.fn() } };
});

const PROFILE = "https://www.linkedin.com/in/test-person-1";
const ONE = personRecord({ id: "p-1", company_id: "c-1", name: "Test Person 1", linkedin_url: PROFILE });
const TWO = personRecord({ id: "p-2", company_id: "c-1", name: "Test Person 2" });
const NOTE = "Hello Test Person 1, I would like to connect.";
const FOLLOW_UP = "Thanks for connecting, Test Person 1.";
const clipboard = jest.mocked(Clipboard.setStringAsync);

const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
afterAll(() => {
  alert.mockRestore();
  openURL.mockRestore();
});

beforeEach(() => {
  storedItems.clear();
  storeSession();
  jest.clearAllMocks();
  clipboard.mockResolvedValue(true);
  store.dispatch(baseApi.util.resetApiState());
});


/** People held in memory, so what a reload returns is what the writes left. */
function servePeople(initial: Person[], writes: Record<string, FakeRoute> = {}) {
  let people = [...initial];
  // When set, every save is answered by this instead, so a test can hold, refuse or fail the next one.
  let refusal: FakeRoute | null = null;
  const sent = serve({
    "POST /auth/mobile/refresh": () => ({ status: 200, data: tokens(1) }),
    ...EMPTY_BOARD,
    "GET /users/me": () => ({ status: 200, data: { id: "u1", email: "me@example.com", ai_enabled: true } }),
    "GET /people": () => ({ status: 200, data: { items: people, total: people.length } }),
    ...Object.fromEntries(
      people.map((person) => [
        `PATCH /people/${person.id}`,
        (body: Record<string, unknown>, params): ReturnType<FakeRoute> => {
          if (refusal) return refusal(body, params);
          const { reply, saved: next } = applyPersonPatch(people.find((candidate) => candidate.id === person.id) as Person, body);
          if (next === null) return reply;
          // Each step sets its own date, so an Undo that puts back the wrong step shows.
          if (body.status !== undefined) next.next_follow_up_on = body.status === "messaged" ? "2099-01-12" : "2099-01-05";
          people = people.map((candidate) => (candidate.id === next.id ? next : candidate));
          return { status: 200, data: next };
        },
      ]),
    ),
    ...writes,
  });
  return {
    sent,
    /** Answers every save with this route from now on, or normally again when null. */
    refuse: (route: FakeRoute | null) => {
      refusal = route;
    },
    /** The person is removed on the server (a reload no longer lists them). */
    remove: (id: string) => {
      people = people.filter((person) => person.id !== id);
    },
    /** What the server now holds for a person, changed elsewhere (so on a new version). */
    set: (id: string, change: Partial<Person>) => {
      people = people.map((person) => (person.id === id ? { ...person, ...change, updated_at: nextPersonVersion() } : person));
    },
    /** A draft the server has just written and saved on the person, as the answer to the draft request. */
    drafted: (text: string, field: "connection_note" | "follow_up_message" = "connection_note", id = "p-1") => {
      people = people.map((person) => (person.id === id ? { ...person, [field]: text, updated_at: nextPersonVersion() } : person));
      return { status: 200, data: { text, length: text.length, limit: CONNECTION_NOTE_MAX_LENGTH, person: people.find((person) => person.id === id) } };
    },
  };
}

const drafts = (sent: ReturnType<typeof serve>) => sent.filter(({ route }) => route.startsWith("POST /people/") && route.endsWith("/draft"));
const patches = (sent: ReturnType<typeof serve>, id = "p-1") => sent.filter(({ route }) => route === `PATCH /people/${id}`).map(({ body }) => patchFields(body));
/** The version of the person the People list holds now, as another screen would send it. */
const cachedVersion = (id = "p-1") => peopleApi.endpoints.listPeople.select()(store.getState() as never).data?.items.find((person) => person.id === id)?.updated_at ?? "";
/** The version each save to a person was sent on. */
const versions = (sent: ReturnType<typeof serve>, id = "p-1") => sent.filter(({ route }) => route === `PATCH /people/${id}`).map(({ body }) => body.expected_updated_at);

async function openDrafting(name: string) {
  await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName(MESSAGES.open, name) }));
  await screen.findByText(MESSAGES.title(name));
}

/** The counter is for the eye only, so screen readers (and role queries) never see it. */
const counter = () => screen.getByTestId("character-counter", { includeHiddenElements: true }).props.children as string;
/** The Undo inside the sheet; the toast's own, behind it, is another button. */
const sheetUndo = () => within(screen.getByTestId(FORM_SHEET_TEST_ID)).queryByRole("button", { name: PHONE.undo });
const noteField = () => screen.getByPlaceholderText(MESSAGES.notePlaceholder);

describe("writing a draft", () => {
  it("opens from the person, shows the wait while the draft is written, then the draft with its length", async () => {
    const held = heldReplies();
    const { sent, drafted } = servePeople([ONE, TWO], { "POST /people/p-1/draft": held.route });
    await renderApp("/people");
    await openDrafting("Test Person 1");
    expect(counter()).toBe("0 / 200");

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.write }));

    expect(await screen.findByTestId("draft-wait")).toBeTruthy();
    expect(screen.getByRole("button", { name: MESSAGES.writing }).props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(screen.getByRole("tab", { name: MESSAGES.followUpTab }).props.accessibilityState).toMatchObject({ disabled: true });
    await held.answer(0, drafted(NOTE));

    expect(await screen.findByDisplayValue(NOTE)).toBeTruthy();
    expect(screen.queryByTestId("draft-wait")).toBeNull();
    expect(counter()).toBe(`${NOTE.length} / 200`);
    expect(screen.getByText(MESSAGES.drafted)).toBeTruthy();
    expect(screen.getByRole("button", { name: MESSAGES.regenerate })).toBeTruthy();
    expect(drafts(sent).map(({ body }) => body)).toEqual([{ kind: "connection_note" }]);
  });

  it("starts on the follow-up for someone already connected", async () => {
    servePeople([{ ...ONE, status: "connected", follow_up_message: FOLLOW_UP }]);
    await renderApp("/people");
    await openDrafting("Test Person 1");

    expect(screen.getByDisplayValue(FOLLOW_UP)).toBeTruthy();
    expect(screen.getByText(MESSAGES.followUpAim(500))).toBeTruthy();
    expect(counter()).toBe(`${FOLLOW_UP.length} / 500`);
  });

  it("sends one request however often Write is pressed", async () => {
    const held = heldReplies();
    const { sent } = servePeople([ONE], { "POST /people/p-1/draft": held.route });
    await renderApp("/people");
    await openDrafting("Test Person 1");

    const write = screen.getByRole("button", { name: MESSAGES.write });
    await fireEvent.press(write);
    await fireEvent.press(write);
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.writing }));

    expect(drafts(sent)).toHaveLength(1);
  });

  it("shows the failure in the sheet, keeps what was there, and writes again on retry", async () => {
    let failing = true;
    const { sent, drafted } = servePeople([{ ...ONE, connection_note: "Old note" }], {
      "POST /people/p-1/draft": () => (failing ? { status: 500, data: { detail: "model failed" } } : drafted(NOTE)),
    });
    await renderApp("/people");
    await openDrafting("Test Person 1");

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.regenerate }));

    expect(await screen.findByText(PHONE_DRAFT_MESSAGES.couldntDraft)).toBeTruthy();
    expect(screen.getByDisplayValue("Old note")).toBeTruthy();
    failing = false;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.regenerate }));

    expect(await screen.findByDisplayValue(NOTE)).toBeTruthy();
    expect(screen.queryByText(PHONE_DRAFT_MESSAGES.couldntDraft)).toBeNull();
    expect(drafts(sent)).toHaveLength(2);
  });

  it("says in the server's words when the daily limit is spent, and in ours when it is the short window", async () => {
    let reply: ReturnType<FakeRoute> = { status: 429, data: { detail: { code: "ai_daily_limit_reached", reason: "You have used today's AI drafts. It resets at 00:00 UTC." } } };
    servePeople([ONE], { "POST /people/p-1/draft": () => reply });
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.write }));
    expect(await screen.findByText("You have used today's AI drafts. It resets at 00:00 UTC.")).toBeTruthy();

    reply = { status: 429, data: {} };
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.write }));

    expect(await screen.findByText(RATE_LIMITED_MESSAGES.outreachDraft)).toBeTruthy();
  });

  it("offers no Write for someone outside private testing, and still takes their own message", async () => {
    const { sent } = servePeople([ONE], { "GET /users/me": () => ({ status: 200, data: { id: "u1", email: "me@example.com", ai_enabled: false } }) });
    await renderApp("/people");
    await openDrafting("Test Person 1");

    expect(await screen.findByText(AI_REFUSAL_MESSAGES.ai_not_enabled)).toBeTruthy();
    expect(screen.queryByRole("button", { name: MESSAGES.write })).toBeNull();
    await fireEvent.changeText(noteField(), "My own words");
    expect(screen.getByRole("button", { name: MESSAGES.copy }).props.accessibilityState).toMatchObject({ disabled: false });
    expect(drafts(sent)).toHaveLength(0);
  });

  it("asks before a new draft replaces an edit, and leaves the edit when told to keep it", async () => {
    const { sent, drafted } = servePeople([{ ...ONE, connection_note: "Saved note" }], { "POST /people/p-1/draft": () => drafted(NOTE) });
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.changeText(screen.getByDisplayValue("Saved note"), "Saved note, edited");

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.regenerate }));

    expect(alert).toHaveBeenLastCalledWith(REPLACE_EDIT_COPY.discardTitle, REPLACE_EDIT_COPY.discardBody, expect.anything(), expect.anything());
    expect(drafts(sent)).toHaveLength(0);
    expect(screen.getByDisplayValue("Saved note, edited")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.regenerate }));
    await alertButton(REPLACE_EDIT_COPY.discard).onPress?.();

    expect(await screen.findByDisplayValue(NOTE)).toBeTruthy();
    expect(patches(sent)).toEqual([]);
  });
});

describe("a draft that outlives the sheet", () => {
  it("doesn't turn up in another person's sheet", async () => {
    const held = heldReplies();
    const { sent, drafted } = servePeople([ONE, TWO], { "POST /people/p-1/draft": held.route });
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.write }));
    await screen.findByTestId("draft-wait");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));
    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());

    await openDrafting("Test Person 2");
    const before = sent.filter(({ route }) => route === "GET /people").length;
    await held.answer(0, drafted(NOTE));
    // The answer reloads the list, so nothing is left to arrive for the sheet that is open.
    await waitFor(() => expect(sent.filter(({ route }) => route === "GET /people").length).toBeGreaterThan(before));

    expect(noteField().props.value).toBe("");
    expect(screen.queryByTestId("draft-wait")).toBeNull();
    expect(screen.queryByText(MESSAGES.drafted)).toBeNull();
    expect(drafts(sent)).toHaveLength(1);
  });

  it("shows the wait again when the sheet is opened for the same person meanwhile, then the draft, and starts no second one", async () => {
    const held = heldReplies();
    const { sent, drafted } = servePeople([ONE], { "POST /people/p-1/draft": held.route });
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.write }));
    await screen.findByTestId("draft-wait");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));
    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());

    await openDrafting("Test Person 1");

    expect(await screen.findByTestId("draft-wait")).toBeTruthy();
    expect(screen.getByRole("button", { name: MESSAGES.writing }).props.accessibilityState).toMatchObject({ disabled: true });
    await held.answer(0, drafted(NOTE));

    expect(await screen.findByDisplayValue(NOTE)).toBeTruthy();
    expect(screen.getByText(MESSAGES.drafted)).toBeTruthy();
    expect(drafts(sent)).toHaveLength(1);
  });

  it("does not show an old draft's answer again when the sheet is opened later", async () => {
    const { sent, drafted } = servePeople([ONE], { "POST /people/p-1/draft": () => drafted(NOTE) });
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.write }));
    await screen.findByDisplayValue(NOTE);
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));
    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());

    await openDrafting("Test Person 1");

    expect(screen.queryByText(MESSAGES.drafted)).toBeNull();
    expect(drafts(sent)).toHaveLength(1);
  });

  async function closedMidWrite() {
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.write }));
    await screen.findByTestId("draft-wait");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));
    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
  }

  it("shows an answer that landed while closed when it is opened again, before the list has reloaded, with no second request", async () => {
    const held = heldReplies();
    const reload = heldReplies();
    let isHolding = false;
    // The list reload that follows the answer is still on its way when the sheet is opened again.
    const { sent, drafted } = servePeople([ONE], {
      "POST /people/p-1/draft": held.route,
      "GET /people": (...args) => (isHolding ? reload.route(...args) : { status: 200, data: { items: [ONE], total: 1 } }),
    });
    await closedMidWrite();
    isHolding = true;
    await held.answer(0, drafted(NOTE));

    await openDrafting("Test Person 1");

    expect(screen.getByDisplayValue(NOTE)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));
    await waitFor(() => expect(clipboard).toHaveBeenCalledWith(NOTE));
    expect(drafts(sent)).toHaveLength(1);
    await reload.answerAll({ status: 200, data: { items: [{ ...ONE, connection_note: NOTE }], total: 1 } });
  });

  it("keeps what was changed on the website afterwards, not the answer that landed while closed", async () => {
    const held = heldReplies();
    const { sent, set, drafted } = servePeople([ONE], { "POST /people/p-1/draft": held.route });
    await closedMidWrite();
    await held.answer(0, drafted(NOTE));
    await waitFor(() => expect(sent.filter(({ route }) => route === "GET /people").length).toBeGreaterThan(1));
    const reloads = sent.filter(({ route }) => route === "GET /people").length;

    set("p-1", { connection_note: "Changed on the website", role: "Zzrole" });
    await act(async () => {
      store.dispatch(peopleApi.util.invalidateTags([{ type: PEOPLE_TAG, id: PEOPLE_LIST_ID }]));
    });
    await waitFor(() => expect(sent.filter(({ route }) => route === "GET /people").length).toBeGreaterThan(reloads));
    await screen.findByText(/Zzrole/);
    await openDrafting("Test Person 1");

    expect(screen.getByDisplayValue("Changed on the website")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));
    await waitFor(() => expect(clipboard).toHaveBeenCalledWith("Changed on the website"));
    expect(patches(sent)).toEqual([]);
  });

  it("says once, when the sheet is opened again, that a draft failed while it was closed, and offers another try", async () => {
    const held = heldReplies();
    servePeople([ONE], { "POST /people/p-1/draft": held.route });
    await closedMidWrite();
    await held.answer(0, { status: 500, data: { detail: "model failed" } });

    await openDrafting("Test Person 1");

    expect(await screen.findByText(PHONE_DRAFT_MESSAGES.couldntDraft)).toBeTruthy();
    expect(screen.getByRole("button", { name: MESSAGES.write }).props.accessibilityState).not.toMatchObject({ disabled: true });
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));
    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
    await openDrafting("Test Person 1");
    expect(screen.queryByText(PHONE_DRAFT_MESSAGES.couldntDraft)).toBeNull();
  });

  it("says so when the draft that a reopened sheet was waiting on fails", async () => {
    const held = heldReplies();
    servePeople([ONE], { "POST /people/p-1/draft": held.route });
    await closedMidWrite();
    await openDrafting("Test Person 1");
    await screen.findByTestId("draft-wait");

    await held.answer(0, { status: 500, data: { detail: "model failed" } });

    expect(await screen.findByText(PHONE_DRAFT_MESSAGES.couldntDraft)).toBeTruthy();
    expect(screen.queryByTestId("draft-wait")).toBeNull();
  });

  it("says the person is gone, and lets the sheet close, when they were removed while the draft was written", async () => {
    const held = heldReplies();
    servePeople([ONE], { "POST /people/p-1/draft": held.route });
    await closedMidWrite();
    await held.answer(0, { status: 404, data: { detail: "Person not found" } });

    await openDrafting("Test Person 1");

    expect(await screen.findByText(PHONE.gonePerson)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));
    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
  });

  it("closes after one Close, with nothing saved, when the person was removed while an edit was unsaved", async () => {
    const { sent, remove } = servePeople([ONE, TWO], { "PATCH /people/p-1": () => ({ status: 404, data: { detail: "Person not found" } }) });
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.changeText(noteField(), NOTE);
    remove("p-1");

    await act(async () => {
      store.dispatch(peopleApi.util.invalidateTags([{ type: PEOPLE_TAG, id: PEOPLE_LIST_ID }]));
    });

    expect(await screen.findByText(PHONE.gonePerson)).toBeTruthy();
    expect(screen.getByRole("button", { name: MESSAGES.copy }).props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));
    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
    expect(patches(sent)).toEqual([]);
  });

  it("says the person is gone when saving an edit is refused as not found, and the next Close closes without another request", async () => {
    const { sent } = servePeople([ONE], { "PATCH /people/p-1": () => ({ status: 404, data: { detail: "Person not found" } }) });
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.changeText(noteField(), NOTE);

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));
    expect(await screen.findByText(PHONE.gonePerson)).toBeTruthy();
    expect(screen.getByText(MESSAGES.title("Test Person 1"))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));

    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
    expect(patches(sent)).toHaveLength(1);
  });

  it("reads the wait out when this sheet starts the draft, and says nothing when it is opened on one already in progress", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions").mockImplementation(() => undefined);
    const held = heldReplies();
    servePeople([ONE], { "POST /people/p-1/draft": held.route });
    try {
      await closedMidWrite();
      expect(announce).toHaveBeenCalledWith(PHONE_DRAFT_MESSAGES.waitHeading, { queue: true });
      announce.mockClear();

      await openDrafting("Test Person 1");
      await screen.findByTestId("draft-wait");

      expect(announce).not.toHaveBeenCalledWith(PHONE_DRAFT_MESSAGES.waitHeading, expect.anything());
    } finally {
      announce.mockRestore();
    }
  });

  it("keeps a person's Draft button off while their status saves", async () => {
    const held = heldReplies();
    servePeople([ONE], { "PATCH /people/p-1": held.route });
    await renderApp("/people");
    await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName("To contact", "Test Person 1") }));
    await fireEvent.press(screen.getByRole("radio", { name: "Closed" }));

    const open = await screen.findByRole("button", { name: PHONE.spokenName(MESSAGES.open, "Test Person 1") });

    expect(open.props.accessibilityState).toMatchObject({ disabled: true });
    await held.answer(0, { status: 200, data: { ...ONE, status: "closed" } });
    await waitFor(() => expect(screen.getByRole("button", { name: PHONE.spokenName(MESSAGES.open, "Test Person 1") }).props.accessibilityState).toMatchObject({ disabled: false }));
  });
});

describe("editing and copying", () => {
  it("copies the edited text, keeps it on the person, and offers to mark it sent", async () => {
    const { sent } = servePeople([ONE]);
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.changeText(noteField(), NOTE);

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));

    expect(await screen.findByText(MESSAGES.sentQuestion)).toBeTruthy();
    expect(clipboard).toHaveBeenCalledWith(NOTE);
    expect(patches(sent)).toEqual([{ connection_note: NOTE }]);
    expect(screen.getByText(MESSAGES.copied)).toBeTruthy();
    expect(openURL).not.toHaveBeenCalled();
  });

  it("opens the profile only after the copy worked and the edit was kept", async () => {
    servePeople([ONE]);
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.changeText(noteField(), NOTE);

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copyAndOpen }));

    await waitFor(() => expect(openURL).toHaveBeenCalledWith(PROFILE));
    expect(clipboard).toHaveBeenCalledWith(NOTE);
  });

  it("says in the sheet, not behind it, when the profile won't open", async () => {
    openURL.mockRejectedValueOnce(new Error("no app"));
    servePeople([ONE]);
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.changeText(noteField(), NOTE);

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copyAndOpen }));

    expect(await screen.findByText(LINK_MESSAGES.couldntOpen)).toBeTruthy();
    // Once, and in the sheet's banner: a toast would show behind it.
    expect(screen.getAllByText(LINK_MESSAGES.couldntOpen)).toHaveLength(1);
    expect(screen.queryByTestId("toast")).toBeNull();
    expect(screen.getByText(MESSAGES.title("Test Person 1"))).toBeTruthy();
  });

  it("says so, and opens nothing, when the phone won't take the copy", async () => {
    clipboard.mockRejectedValue(new Error("no clipboard"));
    servePeople([ONE]);
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.changeText(noteField(), NOTE);

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copyAndOpen }));

    expect(await screen.findByText(MESSAGES.copyFailed)).toBeTruthy();
    expect(openURL).not.toHaveBeenCalled();
    expect(screen.queryByText(MESSAGES.sentQuestion)).toBeNull();
  });

  it("holds Write off while the copy is being made, so a draft can't start under it", async () => {
    let finish: (value: boolean) => void = () => undefined;
    clipboard.mockReturnValueOnce(new Promise<boolean>((resolve) => { finish = resolve; }));
    const { sent } = servePeople([{ ...ONE, connection_note: NOTE }]);
    await renderApp("/people");
    await openDrafting("Test Person 1");

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.regenerate }));

    expect(drafts(sent)).toHaveLength(0);
    await act(async () => finish(true));
    await screen.findByText(MESSAGES.sentQuestion);
  });

  it("offers no Copy & open profile for someone with no profile link", async () => {
    servePeople([TWO]);
    await renderApp("/people");
    await openDrafting("Test Person 2");

    expect(screen.queryByRole("button", { name: MESSAGES.copyAndOpen })).toBeNull();
  });

  it("keeps a note over its limit on screen, unsaved and uncopyable, and asks before closing on it", async () => {
    const { sent } = servePeople([ONE]);
    await renderApp("/people");
    await openDrafting("Test Person 1");
    const tooLong = "x".repeat(CONNECTION_NOTE_MAX_LENGTH + 1);

    await fireEvent.changeText(noteField(), tooLong);

    expect(counter()).toBe("201 / 200");
    expect(screen.getAllByText(MESSAGES.noteTooLong).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: MESSAGES.copy }).props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));
    expect(alert).toHaveBeenLastCalledWith(DISCARD_MESSAGES.discardTitle, DISCARD_MESSAGES.discardBody, expect.anything(), expect.anything());
    expect(clipboard).not.toHaveBeenCalled();
    expect(patches(sent)).toEqual([]);
  });

  it("keeps an empty message from being copied, and says why", async () => {
    servePeople([ONE]);
    await renderApp("/people");
    await openDrafting("Test Person 1");

    const copy = screen.getByRole("button", { name: MESSAGES.copy });

    expect(copy.props.accessibilityState).toMatchObject({ disabled: true });
    expect(copy.props.accessibilityHint).toBe(PHONE_DRAFT_MESSAGES.writeFirst);
  });

  it("saves an edit when the sheet is closed, and stays open with the reason when it can't", async () => {
    let refuse = true;
    const { sent } = servePeople([ONE], { "PATCH /people/p-1": (body) => (refuse ? { status: 422, data: { detail: "nope" } } : { status: 200, data: { ...ONE, ...body } }) });
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.changeText(noteField(), NOTE);

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));
    expect(await screen.findByText("nope")).toBeTruthy();
    expect(screen.getByText(MESSAGES.title("Test Person 1"))).toBeTruthy();

    refuse = false;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));

    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
    expect(patches(sent)).toEqual([{ connection_note: NOTE }, { connection_note: NOTE }]);
  });

  it("saves the follow-up before asking about an over-long note on close", async () => {
    const { sent } = servePeople([ONE]);
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.changeText(noteField(), "x".repeat(CONNECTION_NOTE_MAX_LENGTH + 1));
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    await fireEvent.changeText(screen.getByPlaceholderText(MESSAGES.followUpPlaceholder), FOLLOW_UP);

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));

    await waitFor(() => expect(alert).toHaveBeenLastCalledWith(DISCARD_MESSAGES.discardTitle, DISCARD_MESSAGES.discardBody, expect.anything(), expect.anything()));
    expect(patches(sent)).toEqual([{ follow_up_message: FOLLOW_UP }]);
  });

  it("keeps the follow-up and the note as two messages", async () => {
    const { sent } = servePeople([{ ...ONE, connection_note: "The note" }]);
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    await fireEvent.changeText(screen.getByPlaceholderText(MESSAGES.followUpPlaceholder), FOLLOW_UP);
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.noteTab }));
    expect(screen.getByDisplayValue("The note")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));

    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
    expect(patches(sent)).toEqual([{ follow_up_message: FOLLOW_UP }]);
  });
});

describe("marking it sent", () => {
  async function copied() {
    const served = servePeople([ONE, TWO]);
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.changeText(noteField(), NOTE);
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));
    await screen.findByText(MESSAGES.sentQuestion);
    return served;
  }

  it("moves the status on, closes the sheet, names the person with Undo, and Undo puts it back", async () => {
    const { sent } = await copied();

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.markRequested }));

    expect(await screen.findByText(PHONE.named("Test Person 1", FOLLOW_UP_MESSAGES.statusSavedWithDay("Requested", "Jan 5, 2099")))).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
    expect(patches(sent)).toEqual([{ connection_note: NOTE }, { status: "requested" }]);

    await fireEvent.press(await screen.findByRole("button", { name: PHONE.undo }));

    expect(await screen.findByText(PHONE.named("Test Person 1", PHONE.undone))).toBeTruthy();
    expect(patches(sent).at(-1)).toEqual({ status: "to_contact", next_follow_up_on: null });
  });

  it("sends each save on the version the one before it returned, so its own saves never look like a change elsewhere", async () => {
    const { sent } = await copied();
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    await fireEvent.changeText(screen.getByPlaceholderText(MESSAGES.followUpPlaceholder), FOLLOW_UP);
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.noteTab }));

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.markRequested }));

    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
    const sentOn = versions(sent);
    expect(sentOn).toHaveLength(3);
    expect(sentOn[0]).toBe(ONE.updated_at);
    expect(new Set(sentOn).size).toBe(3);
    expect(screen.queryByText(PERSON_MESSAGES.changedElsewhere)).toBeNull();
  });

  it("saves an edit after a draft on the version the draft returned", async () => {
    const { sent, drafted } = servePeople([ONE], { "POST /people/p-1/draft": () => drafted(NOTE) });
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.write }));
    await screen.findByDisplayValue(NOTE);
    await fireEvent.changeText(noteField(), `${NOTE}!`);

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));

    await screen.findByText(MESSAGES.sentQuestion);
    expect(versions(sent)).toHaveLength(1);
    expect(versions(sent)[0]).not.toBe(ONE.updated_at);
    expect(screen.queryByText(PERSON_MESSAGES.changedElsewhere)).toBeNull();
  });

  it("shows a message changed elsewhere as it is now, keeps the other edit, and says so", async () => {
    const { set } = servePeople([ONE]);
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    await fireEvent.changeText(screen.getByPlaceholderText(MESSAGES.followUpPlaceholder), FOLLOW_UP);
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.noteTab }));
    await fireEvent.changeText(noteField(), NOTE);
    set("p-1", { connection_note: "Written on the website" });

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));

    expect(await screen.findByText(PERSON_MESSAGES.changedElsewhere)).toBeTruthy();
    expect(noteField().props.value).toBe("Written on the website");
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    expect(screen.getByPlaceholderText(MESSAGES.followUpPlaceholder).props.value).toBe(FOLLOW_UP);
  });

  it("shows a message changed elsewhere that a draft's answer carries, and saves on it rather than over it", async () => {
    const { sent, set, drafted } = servePeople([ONE], { "POST /people/p-1/draft": () => drafted(NOTE) });
    await renderApp("/people");
    await openDrafting("Test Person 1");
    set("p-1", { follow_up_message: "Written on the website" });
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.write }));
    await screen.findByDisplayValue(NOTE);

    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    const followUp = () => screen.getByPlaceholderText(MESSAGES.followUpPlaceholder);
    expect(followUp().props.value).toBe("Written on the website");
    await fireEvent.changeText(followUp(), "Written on the website, and here");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));

    await screen.findByText(MESSAGES.sentQuestion);
    expect(patches(sent)).toEqual([{ follow_up_message: "Written on the website, and here" }]);
    expect(screen.queryByText(PERSON_MESSAGES.changedElsewhere)).toBeNull();
  });

  it("says so when a draft's answer brings the other message changed elsewhere over one being typed", async () => {
    const { sent, set, drafted } = servePeople([ONE], { "POST /people/p-1/draft": () => drafted(NOTE) });
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    const followUp = () => screen.getByPlaceholderText(MESSAGES.followUpPlaceholder);
    await fireEvent.changeText(followUp(), FOLLOW_UP);
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.noteTab }));
    set("p-1", { follow_up_message: "Written on the website" });

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.write }));

    await screen.findByDisplayValue(NOTE);
    expect(screen.getByText(PERSON_MESSAGES.changedElsewhere)).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    expect(followUp().props.value).toBe("Written on the website");
    expect(patches(sent)).toEqual([]);
  });

  it("stops keeping edits when an answer brings the other message changed elsewhere, and saves nothing over it", async () => {
    const { sent, set } = servePeople([ONE]);
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.changeText(noteField(), NOTE);
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    const followUp = () => screen.getByPlaceholderText(MESSAGES.followUpPlaceholder);
    await fireEvent.changeText(followUp(), FOLLOW_UP);
    // On another device: the same note (so saving it here changes nothing), and a different follow-up.
    set("p-1", { connection_note: NOTE, follow_up_message: "Written on the website" });

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));

    expect(await screen.findByText(PERSON_MESSAGES.changedElsewhere)).toBeTruthy();
    expect(followUp().props.value).toBe("Written on the website");
    expect(screen.getByText(MESSAGES.title("Test Person 1"))).toBeTruthy();
    expect(patches(sent)).toEqual([{ connection_note: NOTE }]);
  });

  it("moves onto the person as they are now when marking sent is refused, so sending again goes through", async () => {
    const { sent, set } = await copied();
    set("p-1", { notes: "Added on the website" });

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.markRequested }));
    expect(await screen.findByText(PERSON_MESSAGES.changedElsewhere)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.markRequested }));

    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
    expect(patches(sent).at(-1)).toEqual({ status: "requested" });
  });

  it("refuses marking sent a status already set on another device, offers no Undo, and leaves that device's status and date", async () => {
    const { sent, set } = await copied();
    // The website marks them requested and sets a follow-up day; the sheet is still on its own last save.
    set("p-1", { status: "requested" });
    set("p-1", { next_follow_up_on: "2031-05-05" });

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.markRequested }));

    expect(await screen.findByText(PERSON_MESSAGES.changedElsewhere)).toBeTruthy();
    expect(screen.getByText(MESSAGES.title("Test Person 1"))).toBeTruthy();
    expect(screen.queryByRole("button", { name: PHONE.undo })).toBeNull();
    // Already requested, so there is nothing left to mark.
    expect(screen.queryByRole("button", { name: MESSAGES.markRequested })).toBeNull();
    expect(patches(sent)).toEqual([{ connection_note: NOTE }, { status: "requested" }]);
    const stored = peopleApi.endpoints.listPeople.select()(store.getState() as never).data?.items.find((person) => person.id === "p-1");
    expect(stored).toMatchObject({ status: "requested", next_follow_up_on: "2031-05-05" });
  });

  it("puts back the values of the version it marked sent on, not a reload of the list that landed after its save", async () => {
    // A reload read before the note was saved answers after it: the list behind the sheet goes back a version, with a
    // follow-up day the person no longer has.
    let isReloadStale = false;
    const { sent } = servePeople([ONE, TWO], {
      "GET /people": () => {
        const items = isReloadStale ? [{ ...ONE, next_follow_up_on: "2000-01-01" }, TWO] : [ONE, TWO];
        return { status: 200, data: { items, total: items.length } };
      },
    });
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.changeText(noteField(), NOTE);
    isReloadStale = true;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));
    await screen.findByText(MESSAGES.sentQuestion);
    await waitFor(() => expect(cachedVersion()).toBe(ONE.updated_at));

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.markRequested }));
    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
    await fireEvent.press(await screen.findByRole("button", { name: PHONE.undo }));

    await waitFor(() => expect(patches(sent).at(-1)).toEqual({ status: "to_contact", next_follow_up_on: null }));
  });

  it("offers the send for the status its last answer holds, not a stale reload of the list, so it can't be marked over a change elsewhere", async () => {
    // Every reload of the list answers with a read from before any write: after the refusal the list shows them still
    // to contact, while the sheet's last answer has them connected.
    const { sent, set } = servePeople([ONE, TWO], { "GET /people": () => ({ status: 200, data: { items: [ONE, TWO], total: 2 } }) });
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.changeText(noteField(), NOTE);
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));
    await screen.findByText(MESSAGES.sentQuestion);
    set("p-1", { status: "connected" });

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.markRequested }));
    expect(await screen.findByText(PERSON_MESSAGES.changedElsewhere)).toBeTruthy();
    await waitFor(() => expect(cachedVersion()).toBe(ONE.updated_at));

    expect(screen.queryByRole("button", { name: MESSAGES.markRequested })).toBeNull();
    expect(patches(sent).filter((patch) => patch.status !== undefined)).toEqual([{ status: "requested" }]);
  });

  it("keeps an edit of the other message when this one is marked sent", async () => {
    const { sent } = await copied();
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    await fireEvent.changeText(screen.getByPlaceholderText(MESSAGES.followUpPlaceholder), FOLLOW_UP);
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.noteTab }));

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.markRequested }));

    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
    expect(patches(sent)).toEqual([{ connection_note: NOTE }, { follow_up_message: FOLLOW_UP }, { status: "requested" }]);
  });

  it("marks a follow-up sent while the other message is over its limit, and keeps that edit on screen", async () => {
    const { sent } = servePeople([ONE]);
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    await fireEvent.changeText(screen.getByPlaceholderText(MESSAGES.followUpPlaceholder), FOLLOW_UP);
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));
    await screen.findByText(MESSAGES.sentQuestion);
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.noteTab }));
    await fireEvent.changeText(noteField(), "x".repeat(CONNECTION_NOTE_MAX_LENGTH + 1));
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.followUpTab }));

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.markMessaged }));

    await waitFor(() => expect(patches(sent)).toEqual([{ follow_up_message: FOLLOW_UP }, { status: "messaged" }]));
    expect(screen.getByText(MESSAGES.title("Test Person 1"))).toBeTruthy();
    // The question about the message just sent is answered, and the sheet says what is left.
    expect(await screen.findByText(PHONE_DRAFT_MESSAGES.markedOtherNotSaved)).toBeTruthy();
    expect(screen.queryByText(MESSAGES.sentQuestion)).toBeNull();
    expect(screen.queryByRole("button", { name: MESSAGES.markMessaged })).toBeNull();
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.noteTab }));
    expect(counter()).toBe("201 / 200");
    expect(patches(sent)).toHaveLength(2);
  });

  /** The follow-up is marked sent while the note is over its limit, so the sheet stays open on it. */
  async function markedBesideLongNote() {
    const served = servePeople([ONE]);
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    await fireEvent.changeText(screen.getByPlaceholderText(MESSAGES.followUpPlaceholder), FOLLOW_UP);
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));
    await screen.findByText(MESSAGES.sentQuestion);
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.noteTab }));
    await fireEvent.changeText(noteField(), "x".repeat(CONNECTION_NOTE_MAX_LENGTH + 1));
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.markMessaged }));
    await screen.findByText(PHONE_DRAFT_MESSAGES.markedOtherNotSaved);
    return served;
  }

  it("puts the status back from the sheet when the other message is over its limit, with no failure or progress toast behind it", async () => {
    const { sent } = await markedBesideLongNote();

    await fireEvent.press(sheetUndo()!);

    expect(await screen.findByText(PHONE.undone)).toBeTruthy();
    expect(patches(sent).at(-1)).toEqual({ status: "to_contact", next_follow_up_on: null });
    expect(sheetUndo()).toBeNull();
    expect(screen.getByText(MESSAGES.title("Test Person 1"))).toBeTruthy();
  });

  const NOT_FOUND: FakeRoute = () => ({ status: 404, data: { detail: "Person not found" } });
  /** Presses the toast's Undo, which sits behind the sheet: the one that isn't the sheet's. */
  const toastUndo = () => screen.getAllByRole("button", { name: PHONE.undo }).find((button) => button !== sheetUndo());

  it("replaces the toast that offered Undo, so a second Undo can't be pressed after the sheet's worked", async () => {
    await markedBesideLongNote();
    expect(toastUndo()).toBeTruthy();

    await fireEvent.press(sheetUndo()!);

    expect(await screen.findByText(PHONE.named("Test Person 1", PHONE.undone))).toBeTruthy();
    expect(screen.queryAllByRole("button", { name: PHONE.undo })).toEqual([]);
  });

  it("takes the sheet's Undo away once anything newer is saved for them, here by saving the other message", async () => {
    const { sent } = await markedBesideLongNote();
    expect(sheetUndo()).toBeTruthy();

    // The note is short enough now, and copying saves it.
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.noteTab }));
    await fireEvent.changeText(noteField(), NOTE);
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));

    await waitFor(() => expect(patches(sent).at(-1)).toEqual({ connection_note: NOTE }));
    await waitFor(() => expect(sheetUndo()).toBeNull());
  });

  it("takes the sheet's Undo away when another screen saves something for them", async () => {
    await markedBesideLongNote();

    await act(async () => {
      await store.dispatch(peopleApi.endpoints.updatePerson.initiate({ id: "p-1", patch: { role: "recruiter" }, expectedUpdatedAt: cachedVersion() })).unwrap();
    });

    expect(sheetUndo()).toBeNull();
  });

  it("keeps the sheet's Undo, busy while it saves and with the reason after a failure, so it can be tried again", async () => {
    const held = heldReplies();
    const { sent, refuse } = await markedBesideLongNote();
    refuse(held.route);

    await fireEvent.press(sheetUndo()!);

    // The button stays while its own save is the latest write, and says it is working.
    const working = await within(screen.getByTestId(FORM_SHEET_TEST_ID)).findByRole("button", { name: PHONE.undoing });
    expect(working.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    await held.answer(0, { status: 500, data: { detail: "boom" } });
    expect(await screen.findByText(PHONE.couldntUndo)).toBeTruthy();
    await waitFor(() => expect(sheetUndo()!.props.accessibilityState).not.toMatchObject({ disabled: true }));
    refuse(null);
    await fireEvent.press(sheetUndo()!);
    expect(await screen.findByText(PHONE.undone)).toBeTruthy();
    expect(patches(sent).at(-1)).toEqual({ status: "to_contact", next_follow_up_on: null });
    expect(sheetUndo()).toBeNull();
  });

  it("takes the sheet's Undo away when the toast's Undo has put the status back", async () => {
    const { sent } = await markedBesideLongNote();

    await fireEvent.press(toastUndo()!);

    await waitFor(() => expect(patches(sent).at(-1)).toEqual({ status: "to_contact", next_follow_up_on: null }));
    await waitFor(() => expect(sheetUndo()).toBeNull());
  });

  it("says the person is gone, and closes without another request, when the sheet's Undo finds them removed", async () => {
    const { sent, refuse } = await markedBesideLongNote();
    refuse(NOT_FOUND);

    await fireEvent.press(sheetUndo()!);

    expect(await screen.findByText(PHONE.gonePerson)).toBeTruthy();
    expect(sheetUndo()).toBeNull();
    const before = patches(sent).length;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));
    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
    expect(patches(sent)).toHaveLength(before);
    expect(alert).not.toHaveBeenCalled();
  });

  it("says the person is gone, and closes without another request, when marking sent finds them removed", async () => {
    const { sent, refuse } = servePeople([ONE]);
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.changeText(noteField(), NOTE);
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));
    await screen.findByText(MESSAGES.sentQuestion);
    refuse(NOT_FOUND);

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.markRequested }));

    expect(await screen.findByText(PHONE.gonePerson)).toBeTruthy();
    expect(screen.queryByRole("button", { name: MESSAGES.markRequested })).toBeNull();
    const before = patches(sent).length;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));
    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
    expect(patches(sent)).toHaveLength(before);
  });

  it("no longer offers Undo once it is refused because they changed elsewhere", async () => {
    const { set } = await markedBesideLongNote();
    set("p-1", { status: "replied" });

    await fireEvent.press(sheetUndo() as never);

    expect(await screen.findByText(PERSON_MESSAGES.changedElsewhere)).toBeTruthy();
    expect(sheetUndo()).toBeNull();
  });

  it("puts back the status as it was before the last send, not as it was when the sheet opened", async () => {
    const { sent } = await markedBesideLongNote();
    // Moved on elsewhere meanwhile, and the note is now short enough to keep.
    await act(async () => {
      await store.dispatch(peopleApi.endpoints.updatePerson.initiate({ id: "p-1", patch: { status: "connected" }, expectedUpdatedAt: cachedVersion() })).unwrap();
    });
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.noteTab }));
    await fireEvent.changeText(noteField(), NOTE);
    await fireEvent.press(screen.getByRole("tab", { name: MESSAGES.followUpTab }));
    await fireEvent.changeText(screen.getByPlaceholderText(MESSAGES.followUpPlaceholder), `${FOLLOW_UP}!`);

    // The sheet's edits were based on the version before that change: the first save is refused, says so, and moves
    // the sheet onto them as they are now (connected), keeping the edit.
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));
    expect(await screen.findByText(PERSON_MESSAGES.changedElsewhere)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));
    await screen.findByText(MESSAGES.sentQuestion);

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.markMessaged }));

    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
    await fireEvent.press(await screen.findByRole("button", { name: PHONE.undo }));
    await waitFor(() => expect(patches(sent).at(-1)).toEqual({ status: "connected", next_follow_up_on: "2099-01-05" }));
  });

  it("keeps what was typed after the copy when the message is marked sent", async () => {
    const { sent } = await copied();
    await fireEvent.changeText(noteField(), `${NOTE} Thanks!`);

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.markRequested }));

    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
    expect(patches(sent)).toEqual([{ connection_note: NOTE }, { connection_note: `${NOTE} Thanks!` }, { status: "requested" }]);
  });

  it("keeps the sheet open and says why when the status can't be saved, and marks it on retry", async () => {
    let refuse = true;
    const { sent } = servePeople([ONE], {
      "PATCH /people/p-1": (body) => (body.status !== undefined && refuse ? { status: 422, data: { detail: "not now" } } : { status: 200, data: { ...ONE, ...body } }),
    });
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.changeText(noteField(), NOTE);
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));
    await screen.findByText(MESSAGES.sentQuestion);

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.markRequested }));

    expect(await screen.findByText("not now")).toBeTruthy();
    expect(screen.getByText(MESSAGES.title("Test Person 1"))).toBeTruthy();
    refuse = false;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.markRequested }));

    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
    expect(patches(sent).filter((body) => body.status !== undefined)).toHaveLength(2);
  });

  it("holds the person's other buttons off while the status saves, and saves it once however often it is pressed", async () => {
    const held = heldReplies();
    const { sent } = servePeople([ONE], { "PATCH /people/p-1": (body, params) => (body.status === undefined ? { status: 200, data: { ...ONE, ...body } } : held.route(body, params)) });
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.changeText(noteField(), NOTE);
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));
    await screen.findByText(MESSAGES.sentQuestion);

    const mark = screen.getByRole("button", { name: MESSAGES.markRequested });
    await fireEvent.press(mark);
    await fireEvent.press(mark);

    expect(screen.getByRole("button", { name: MESSAGES.copy }).props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByRole("tab", { name: MESSAGES.followUpTab }).props.accessibilityState).toMatchObject({ disabled: true });
    await held.answer(0, { status: 200, data: { ...ONE, status: "requested", next_follow_up_on: "2099-01-05" } });
    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Test Person 1"))).toBeNull());
    expect(patches(sent).filter((body) => body.status !== undefined)).toHaveLength(1);
  });

  it("offers nothing to mark for someone already past that step", async () => {
    servePeople([{ ...ONE, status: "requested" }]);
    await renderApp("/people");
    await openDrafting("Test Person 1");
    await fireEvent.changeText(noteField(), NOTE);

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));

    expect(await screen.findByText(MESSAGES.copied)).toBeTruthy();
    expect(screen.queryByText(MESSAGES.sentQuestion)).toBeNull();
  });
});

describe("at the largest text size", () => {
  it("still has every action", async () => {
    setFontScale(2);
    servePeople([ONE]);
    await renderApp("/people");
    await openDrafting("Test Person 1");

    for (const name of [MESSAGES.write, MESSAGES.copy, MESSAGES.copyAndOpen, MESSAGES.close]) expect(screen.getByRole("button", { name })).toBeTruthy();
    expect(screen.getByRole("tab", { name: MESSAGES.followUpTab })).toBeTruthy();
  });

  it("shows as many lines of the message as at the default size, up to a share of the screen", async () => {
    setFontScale(2);
    servePeople([ONE]);
    await renderApp("/people");
    await openDrafting("Test Person 1");

    const { maxHeight } = StyleSheet.flatten(screen.getByLabelText(MESSAGES.noteLabel).props.style);
    expect(maxHeight).toBe(Math.min(fontSize.md * 2 * DRAFT_LINE_HEIGHT_RATIO * NOTE_VISIBLE_LINES, Dimensions.get("window").height * DRAFT_MAX_SCREEN_SHARE));
  });

  it("keeps the message box to a share of a short screen, so the buttons under it stay above the keyboard", async () => {
    const tall = Dimensions.get("window");
    setFontScale(3.5);
    Dimensions.set({ window: { ...tall, height: 500, fontScale: 3.5 }, screen: { ...tall, height: 500, fontScale: 3.5 } });
    try {
      servePeople([ONE]);
      await renderApp("/people");
      await openDrafting("Test Person 1");

      const { maxHeight } = StyleSheet.flatten(screen.getByLabelText(MESSAGES.noteLabel).props.style);
      expect(maxHeight).toBe(500 * DRAFT_MAX_SCREEN_SHARE);
    } finally {
      Dimensions.set({ window: tall, screen: tall });
    }
  });
});
