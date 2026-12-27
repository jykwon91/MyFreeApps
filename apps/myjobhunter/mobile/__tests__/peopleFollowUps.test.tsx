/** Outreach status and follow-ups: the Dashboard's count, the People screen and its choice and date sheets. */
import { LINKEDIN_CONNECTION_MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { baseApi } from "@platform/core/store/baseApi";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { Alert } from "react-native";
import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { formatCalendarDate } from "@myjobhunter/api-client/utils/formatCalendarDate";
import { PEOPLE_LIST_ID, PEOPLE_TAG } from "@myjobhunter/api-client/constants/peopleTag";
import { peopleApi } from "@myjobhunter/api-client/store/peopleApi";
import { PERSON_MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import { SHOWING_LAST_LOADED_MESSAGE } from "@platform/mobile";
import { alertButton } from "@platform/mobile/test-support/alertButton";
import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { storeSession, tokens } from "@platform/mobile/test-support/storedSession";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { PHONE_PEOPLE_MESSAGES as PHONE } from "../src/constants/people";
import { store } from "../src/lib/store";
import { heldReplies } from "../test-support/heldReplies";
import { companyDetailRoutes } from "../test-support/companyDetailRoutes";
import { companyRecord } from "../test-support/companyRecord";
import { EMPTY_BOARD } from "../test-support/emptyBoard";
import { applyPersonPatch, nextPersonVersion, patchFields } from "@myjobhunter/api-client/__tests__/support/personPatch";
import { personRecord } from "../test-support/personRecord";
import { renderApp } from "../test-support/renderApp";
import { renderCompanyDetail } from "../test-support/renderCompanyDetail";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-crypto", () => ({ randomUUID: jest.fn(() => "key-1") }));
jest.mock("@react-native-community/datetimepicker", () => {
  const { View } = jest.requireActual("react-native");
  return { __esModule: true, default: View, DateTimePickerAndroid: { open: jest.fn() } };
});

const SAM = personRecord({
  id: "p-1",
  company_id: "c-1",
  name: "Test Person 1",
  role: "recruiter",
  status: "requested",
  next_follow_up_on: "2026-12-01",
  follow_up_due: true,
});
const ADA = personRecord({ id: "p-2", company_id: "c-1", name: "Test Person 2" });

beforeEach(() => {
  storedItems.clear();
  storeSession();
  jest.clearAllMocks();
  store.dispatch(baseApi.util.resetApiState());
});

/** People held in memory, so what shows after a write is what the reload returned. */
function servePeople(initial: Person[], writes: Record<string, FakeRoute> = {}) {
  let people = [...initial];
  return serve({
    "POST /auth/mobile/refresh": () => ({ status: 200, data: tokens(1) }),
    ...EMPTY_BOARD,
    "GET /people": (_body, params) => {
      const items = params.due ? people.filter((person) => person.follow_up_due) : people;
      return { status: 200, data: { items, total: items.length } };
    },
    "PATCH /people/p-1": (body) => {
      const { reply, saved: next } = applyPersonPatch(people[0], body);
      if (next === null) return reply;
      // As the server does: messaging schedules a follow-up, and a later day isn't due.
      if (body.status === "messaged") next.next_follow_up_on = "2099-01-05";
      next.follow_up_due = next.next_follow_up_on !== null && next.next_follow_up_on <= "2026-12-14";
      people = people.map((person) => (person.id === next.id ? next : person));
      return { status: 200, data: next };
    },
    ...writes,
  });
}

const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
afterAll(() => alert.mockRestore());
const patches = (sent: ReturnType<typeof serve>) => sent.filter(({ route }) => route === "PATCH /people/p-1").map(({ body }) => patchFields(body));
const row = (id: string) => within(screen.getByTestId(`people-row-${id}`));

it("counts who is due on the Dashboard and opens them", async () => {
  servePeople([SAM, ADA]);
  await renderApp();

  await fireEvent.press(await screen.findByRole("button", { name: MESSAGES.dueCount(1) }));

  expect(await screen.findByTestId("people-row-p-1")).toBeTruthy();
  expect(screen.queryByTestId("people-row-p-2")).toBeNull();
  expect(row("p-1").getByText(MESSAGES.due)).toBeTruthy();
});

it("says nothing on the Dashboard when no one is due", async () => {
  const due = heldReplies();
  const sent = servePeople([ADA], { "GET /people": (_body, params) => (params.due ? due.route(_body, params) : { status: 200, data: { items: [ADA], total: 1 } }) });
  await renderApp();
  await waitFor(() => expect(sent.some(({ route, params }) => route === "GET /people" && params.due)).toBe(true));

  await due.answer(0, { status: 200, data: { items: [], total: 0 } });

  expect(screen.queryByRole("button", { name: /follow-ups? due today/ })).toBeNull();
  expect(screen.queryByText(MESSAGES.dueCheckFailed)).toBeNull();
});

it("changes a status from the choice sheet and moves the person out of Due", async () => {
  const sent = servePeople([SAM, ADA]);
  await renderApp("/people");

  await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName("Requested", "Test Person 1") }));
  await fireEvent.press(screen.getByRole("radio", { name: "Messaged" }));

  expect(await screen.findByText(MESSAGES.nothingDue)).toBeTruthy();
  expect(screen.getByText(PHONE.named("Test Person 1", MESSAGES.statusSavedWithDay("Messaged", formatCalendarDate("2099-01-05"))))).toBeTruthy();
  expect(patches(sent)).toEqual([{ status: "messaged" }]);

  await fireEvent.press(screen.getByRole("radio", { name: "Messaged (1)" }));
  expect(row("p-1").queryByText(MESSAGES.due)).toBeNull();
});

it("clears a follow-up date in its sheet, and keeps the sheet when the save is refused", async () => {
  let refuse = true;
  const sent = servePeople([SAM], {
    "PATCH /people/p-1": () =>
      refuse ? { status: 422, data: { detail: "nope" } } : { status: 200, data: { ...SAM, next_follow_up_on: null, follow_up_due: false } },
  });
  await renderApp("/people");
  await fireEvent.press(await screen.findByRole("button", { name: new RegExp(`^Due Follow up .*, Test Person 1$`) }));
  await fireEvent.press(screen.getByRole("button", { name: "Clear follow-up date" }));

  await fireEvent.press(screen.getByRole("button", { name: MESSAGES.save }));
  expect(await screen.findByText("nope")).toBeTruthy();

  refuse = false;
  await fireEvent.press(screen.getByRole("button", { name: MESSAGES.save }));
  await waitFor(() => expect(screen.queryByRole("button", { name: MESSAGES.save })).toBeNull());
  expect(patches(sent)).toEqual([{ next_follow_up_on: null }, { next_follow_up_on: null }]);
});

it("offers a retry when the list won't load, and companies when there is no one", async () => {
  let failing = true;
  servePeople([], {
    "GET /people": () => (failing ? { status: 500, data: {} } : { status: 200, data: { items: [], total: 0 } }),
  });
  await renderApp("/people");
  await screen.findByText(MESSAGES.loadFailed);

  failing = false;
  await fireEvent.press(screen.getByRole("button", { name: MESSAGES.retry }));

  expect(await screen.findByText(MESSAGES.noneHeading)).toBeTruthy();
  expect(screen.getByRole("button", { name: MESSAGES.browseCompanies })).toBeTruthy();
});

it("keeps the status and says why when the change is refused", async () => {
  const sent = servePeople([SAM], { "PATCH /people/p-1": () => ({ status: 400, data: {} }) });
  await renderApp("/people");

  await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName("Requested", "Test Person 1") }));
  await fireEvent.press(screen.getByRole("radio", { name: "Messaged" }));

  expect(await screen.findByText(PHONE.named("Test Person 1", MESSAGES.statusFailed))).toBeTruthy();
  await waitFor(() => expect(screen.queryByTestId("status-saving")).toBeNull());
  expect(screen.getByRole("button", { name: PHONE.spokenName("Requested", "Test Person 1") })).toBeTruthy();
  expect(patches(sent)).toEqual([{ status: "messaged" }]);
});

it("opens on Due when the Dashboard's count is tapped, even with another filter already open", async () => {
  servePeople([SAM, personRecord({ id: "p-3", company_id: "c-1", name: "Test Person 3", status: "messaged" })]);
  await renderApp("/people");
  await fireEvent.press(await screen.findByRole("radio", { name: "Messaged (1)" }));
  expect(screen.queryByTestId("people-row-p-1")).toBeNull();

  await act(async () => router.push("/people?due=1"));

  expect(await screen.findByTestId("people-row-p-1")).toBeTruthy();
  expect(screen.queryByTestId("people-row-p-3")).toBeNull();
});

it("keeps the list under the offline banner when a refresh fails", async () => {
  let failing = false;
  servePeople([SAM], { "GET /people": () => (failing ? { status: 500, data: {} } : { status: 200, data: { items: [SAM], total: 1 } }) });
  await renderApp("/people");
  await screen.findByTestId("people-row-p-1");

  failing = true;
  await act(async () => {
    await screen.getByTestId("people-list").props.refreshControl.props.onRefresh();
  });

  expect(await screen.findByText(SHOWING_LAST_LOADED_MESSAGE)).toBeTruthy();
  expect(screen.getByTestId("people-row-p-1")).toBeTruthy();
});

it("shows a follow-up date on a closed person only when one was set on purpose", async () => {
  servePeople([
    personRecord({ id: "p-1", company_id: "c-1", name: "Test Person 1", status: "closed" }),
    personRecord({ id: "p-2", company_id: "c-1", name: "Test Person 2", status: "closed", next_follow_up_on: "2099-02-03" }),
  ]);
  await renderApp("/people");
  await fireEvent.press(await screen.findByRole("radio", { name: "Closed (2)" }));

  expect(row("p-1").queryByText(MESSAGES.setFollowUp)).toBeNull();
  expect(row("p-2").getByText(MESSAGES.followUpOn(formatCalendarDate("2099-02-03")))).toBeTruthy();
});

it("tells the Dashboard's follow-up check failed, and tries it again", async () => {
  let failing = true;
  servePeople([SAM], {
    "GET /people": (_body, params) =>
      params.due && failing ? { status: 500, data: {} } : { status: 200, data: { items: [SAM], total: 1 } },
  });
  await renderApp();
  await screen.findByText(MESSAGES.dueCheckFailed);

  failing = false;
  await fireEvent.press(screen.getByRole("button", { name: MESSAGES.retry }));

  expect(await screen.findByRole("button", { name: MESSAGES.dueCount(1) })).toBeTruthy();
});

it("puts the status and the follow-up date back with Undo, naming who it was for", async () => {
  const sent = servePeople([SAM, ADA]);
  await renderApp("/people");
  await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName("Requested", "Test Person 1") }));
  await fireEvent.press(screen.getByRole("radio", { name: "Messaged" }));
  await screen.findByText(MESSAGES.nothingDue);

  await fireEvent.press(await screen.findByRole("button", { name: PHONE.undo }));

  expect(await screen.findByText(PHONE.named("Test Person 1", PHONE.undone))).toBeTruthy();
  expect(patches(sent)).toEqual([{ status: "messaged" }, { status: "requested", next_follow_up_on: "2026-12-01" }]);
  expect(await screen.findByTestId("people-row-p-1")).toBeTruthy();
});

it("puts back the status as it is now, not as the card was when the picker opened", async () => {
  let list: Person[] = [SAM];
  const sent = servePeople([SAM], { "GET /people": () => ({ status: 200, data: { items: list, total: list.length } }) });
  await renderApp("/people");
  await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName("Requested", "Test Person 1") }));
  // Changed elsewhere while the picker is open, and the list reloads behind it.
  list = [{ ...SAM, status: "connected", next_follow_up_on: "2099-03-01", follow_up_due: false } as Person];
  await act(async () => {
    store.dispatch(peopleApi.util.invalidateTags([{ type: PEOPLE_TAG, id: PEOPLE_LIST_ID }]));
  });
  await waitFor(() => expect(peopleApi.endpoints.listPeople.select()(store.getState() as never).data?.items[0]?.status).toBe("connected"));

  await fireEvent.press(screen.getByRole("radio", { name: "Messaged" }));
  await fireEvent.press(await screen.findByRole("button", { name: PHONE.undo }));

  await waitFor(() => expect(patches(sent)).toEqual([{ status: "messaged" }, { status: "connected", next_follow_up_on: "2099-03-01" }]));
});

it("leaves the status and date buttons alone while the status saves, then shows the saved one at once", async () => {
  const held = heldReplies();
  const closed = { ...SAM, status: "closed", next_follow_up_on: null, follow_up_due: false } as Person;
  let list = [SAM];
  servePeople([SAM], { "PATCH /people/p-1": held.route, "GET /people": () => ({ status: 200, data: { items: list, total: 1 } }) });
  await renderApp("/people");
  const status = await screen.findByRole("button", { name: PHONE.spokenName("Requested", "Test Person 1") });
  await fireEvent.press(status);
  await fireEvent.press(screen.getByRole("radio", { name: "Closed" }));

  const saving = await screen.findByRole("button", { name: PHONE.statusSaving("Requested", "Test Person 1") });
  expect(saving.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
  expect(row("p-1").getByRole("button", { name: /^Due Follow up/ }).props.accessibilityState).toMatchObject({ disabled: true });

  list = [closed];
  await held.answer(0, { status: 200, data: closed });

  expect(await screen.findByText(MESSAGES.nothingDue)).toBeTruthy();
  expect(screen.queryByTestId("status-saving")).toBeNull();
});

it("keeps an open date sheet when a reload takes the person off the list", async () => {
  let reloaded = false;
  servePeople([SAM], {
    "GET /people": () => ({ status: 200, data: { items: reloaded ? [{ ...SAM, follow_up_due: false }] : [SAM], total: 1 } }),
  });
  await renderApp("/people");
  await fireEvent.press(await screen.findByRole("button", { name: /^Due Follow up .*, Test Person 1$/ }));
  await screen.findByRole("button", { name: MESSAGES.save });

  reloaded = true;
  await act(async () => {
    store.dispatch(peopleApi.util.invalidateTags([{ type: PEOPLE_TAG, id: PEOPLE_LIST_ID }]));
  });

  await waitFor(() => expect(screen.queryByTestId("people-row-p-1")).toBeNull());
  expect(screen.getByRole("button", { name: MESSAGES.save })).toBeTruthy();
});

it("offers the filters in one list at a large text size", async () => {
  setFontScale(2);
  servePeople([SAM, personRecord({ id: "p-3", company_id: "c-1", name: "Test Person 3", status: "messaged" })]);
  await renderApp("/people");

  await fireEvent.press(await screen.findByRole("button", { name: `${MESSAGES.filtersLabel}, ${MESSAGES.filterLabel(MESSAGES.dueFilter, 1)}` }));
  await fireEvent.press(screen.getByRole("radio", { name: "Messaged (1)" }));

  expect(await screen.findByTestId("people-row-p-3")).toBeTruthy();
  expect(screen.queryByTestId("people-row-p-1")).toBeNull();
});

it("changes the status of someone on their company's screen, where they stay in the list", async () => {
  const company = companyRecord({ id: "c-1", name: "Test Company 1" });
  servePeople([personRecord({ id: "p-1", company_id: "c-1", name: "Test Person 1", status: "requested", next_follow_up_on: "2026-12-01", follow_up_due: true })], {
    "GET /companies/c-1": companyDetailRoutes(company)["GET /companies/c-1"],
    "GET /companies/c-1/research": companyDetailRoutes(company)["GET /companies/c-1/research"],
    "GET /applications": companyDetailRoutes(company)["GET /applications"],
  });
  await renderCompanyDetail("c-1");

  await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName("Requested", "Test Person 1") }));
  await fireEvent.press(screen.getByRole("radio", { name: "Messaged" }));

  expect(await screen.findByRole("button", { name: PHONE.spokenName("Messaged", "Test Person 1") })).toBeTruthy();
});

it("doesn't show cards under a filter picked from the list as it was on the last visit", async () => {
  let people = [SAM, ADA];
  servePeople([], { "GET /people": () => ({ status: 200, data: { items: people, total: people.length } }) });
  await renderApp("/");
  await act(async () => router.push("/people"));
  await screen.findByTestId("people-row-p-1");

  await act(async () => router.back());
  people = [{ ...SAM, follow_up_due: false }, ADA];
  await act(async () => router.push("/people"));

  expect(screen.queryByTestId("people-row-p-1")).toBeNull();
  // Nobody is due now, so it opens on the first status that has someone: Ada's, not the Due filter of the old list.
  expect(await screen.findByTestId("people-row-p-2")).toBeTruthy();
  expect(screen.queryByTestId("people-row-p-1")).toBeNull();
  expect(screen.getByRole("radio", { name: "To contact (1)" }).props.accessibilityState).toMatchObject({ checked: true });
});

it("keeps a second person's buttons off until their own save ends, however the first one's goes", async () => {
  const held = heldReplies();
  const second = personRecord({ id: "p-2", company_id: "c-1", name: "Test Person 2", status: "requested", next_follow_up_on: "2026-12-01", follow_up_due: true });
  let list = [SAM, second];
  servePeople([SAM, second], {
    "PATCH /people/p-1": held.route,
    "PATCH /people/p-2": held.route,
    "GET /people": () => ({ status: 200, data: { items: list, total: list.length } }),
  });
  await renderApp("/people");
  for (const [name, status] of [["Test Person 1", "Closed"], ["Test Person 2", "Closed"]] as const) {
    await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName("Requested", name) }));
    await fireEvent.press(screen.getByRole("radio", { name: status }));
  }

  // The first one finishes while the second is still saving: the second's buttons stay off.
  await held.answer(0, { status: 200, data: { ...SAM, status: "closed", next_follow_up_on: null, follow_up_due: false } });
  expect(screen.getByRole("button", { name: PHONE.statusSaving("Requested", "Test Person 2") }).props.accessibilityState).toMatchObject({ disabled: true });

  list = [{ ...SAM, status: "closed", follow_up_due: false }, { ...second, status: "closed", follow_up_due: false }];
  await held.answer(1, { status: 200, data: { ...second, status: "closed", next_follow_up_on: null, follow_up_due: false } });
  expect(await screen.findByText(MESSAGES.nothingDue)).toBeTruthy();
});

it("keeps a person's buttons off while an Undo saves, and says so when the Undo is refused", async () => {
  const held = heldReplies();
  let list = [SAM];
  const messaged = { ...SAM, status: "messaged", next_follow_up_on: "2099-01-05", follow_up_due: false } as Person;
  let patchesSent = 0;
  const sent = servePeople([SAM], {
    "PATCH /people/p-1": (body, params) => {
      patchesSent += 1;
      if (patchesSent > 1) return held.route(body, params);
      list = [messaged];
      return { status: 200, data: messaged };
    },
    "GET /people": () => ({ status: 200, data: { items: list, total: list.length } }),
  });
  await renderApp("/people");
  await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName("Requested", "Test Person 1") }));
  await fireEvent.press(screen.getByRole("radio", { name: "Messaged" }));
  await fireEvent.press(await screen.findByRole("radio", { name: "Messaged (1)" }));

  await fireEvent.press(await screen.findByRole("button", { name: PHONE.undo }));

  const saving = await screen.findByRole("button", { name: PHONE.statusSaving("Messaged", "Test Person 1") });
  expect(saving.props.accessibilityState).toMatchObject({ disabled: true });
  await held.answer(0, { status: 400, data: {} });

  expect(await screen.findByText(PHONE.named("Test Person 1", PHONE.couldntUndo))).toBeTruthy();
  expect(patches(sent)).toHaveLength(2);
});

it("settles on the reloaded list when the last visit's reload failed", async () => {
  let failing = false;
  let people = [SAM, ADA];
  servePeople([], { "GET /people": () => (failing ? { status: 500, data: {} } : { status: 200, data: { items: people, total: people.length } }) });
  await renderApp("/");
  await act(async () => router.push("/people"));
  await screen.findByTestId("people-row-p-1");
  await act(async () => router.back());

  // The second visit's reload fails, so the cache holds the first visit's list under an error.
  failing = true;
  await act(async () => router.push("/people"));
  await screen.findByText(SHOWING_LAST_LOADED_MESSAGE);
  await act(async () => router.back());

  failing = false;
  people = [{ ...SAM, follow_up_due: false }, ADA];
  await act(async () => router.push("/people"));

  expect(await screen.findByTestId("people-row-p-2")).toBeTruthy();
  expect(screen.queryByTestId("people-row-p-1")).toBeNull();
});

it("shows the list when the screen is opened again while the first load is still running", async () => {
  const held = heldReplies();
  let loads = 0;
  // The Dashboard's due check is answered at once; only the People list is held.
  servePeople([], {
    "GET /people": (body, params) => {
      if (params.due) return { status: 200, data: { items: [], total: 0 } };
      loads += 1;
      return held.route(body, params);
    },
  });
  await renderApp("/");
  // Two visits in a test fall in one millisecond; real ones are minutes apart. So each clock read is later than the last.
  const realNow = Date.now();
  let reads = 0;
  const clock = jest.spyOn(Date, "now").mockImplementation(() => realNow + (reads += 1));
  try {
    await act(async () => router.push("/people"));
    await screen.findByTestId("people-screen-skeleton");
    await act(async () => router.back());
    await act(async () => router.push("/people"));

    expect(loads).toBe(1);
    await held.answer(0, { status: 200, data: { items: [SAM], total: 1 } });

    expect(await screen.findByTestId("people-row-p-1")).toBeTruthy();
  } finally {
    clock.mockRestore();
  }
});

it("leaves an old Undo alone while a newer change to the same person is saving", async () => {
  const held = heldReplies();
  const messaged = { ...SAM, status: "messaged", next_follow_up_on: "2099-01-05", follow_up_due: false } as Person;
  let patchesSent = 0;
  let list = [SAM];
  const sent = servePeople([SAM], {
    "PATCH /people/p-1": (body, params) => {
      patchesSent += 1;
      if (patchesSent > 1) return held.route(body, params);
      list = [messaged];
      return { status: 200, data: messaged };
    },
    "GET /people": () => ({ status: 200, data: { items: list, total: list.length } }),
  });
  await renderApp("/people");
  await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName("Requested", "Test Person 1") }));
  await fireEvent.press(screen.getByRole("radio", { name: "Messaged" }));
  await screen.findByRole("button", { name: PHONE.undo });
  await fireEvent.press(await screen.findByRole("radio", { name: "Messaged (1)" }));
  await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName("Messaged", "Test Person 1") }));
  await fireEvent.press(screen.getByRole("radio", { name: "Closed" }));

  await fireEvent.press(screen.getByRole("button", { name: PHONE.undo }));

  expect(await screen.findByText(PHONE.named("Test Person 1", PHONE.undoBlocked))).toBeTruthy();
  expect(patches(sent)).toHaveLength(2);
  await held.answer(0, { status: 200, data: { ...messaged, status: "closed", next_follow_up_on: null } });
});

it("leaves an old Undo alone after a follow-up date was saved for the same person, even while that save runs", async () => {
  const held = heldReplies();
  const messaged = { ...SAM, status: "messaged", next_follow_up_on: "2099-01-05", follow_up_due: false } as Person;
  let patchesSent = 0;
  let list = [SAM];
  const sent = servePeople([SAM], {
    "PATCH /people/p-1": (body, params) => {
      patchesSent += 1;
      if (patchesSent > 1) return held.route(body, params);
      list = [messaged];
      return { status: 200, data: messaged };
    },
    "GET /people": () => ({ status: 200, data: { items: list, total: list.length } }),
  });
  await renderApp("/people");
  await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName("Requested", "Test Person 1") }));
  await fireEvent.press(screen.getByRole("radio", { name: "Messaged" }));
  await screen.findByRole("button", { name: PHONE.undo });
  await fireEvent.press(await screen.findByRole("radio", { name: "Messaged (1)" }));
  await fireEvent.press(await screen.findByRole("button", { name: new RegExp("^Follow up .*, Test Person 1$") }));
  await fireEvent.press(screen.getByRole("button", { name: "Clear follow-up date" }));
  await fireEvent.press(screen.getByRole("button", { name: MESSAGES.save }));

  await fireEvent.press(screen.getByRole("button", { name: PHONE.undo }));

  expect(await screen.findByText(PHONE.named("Test Person 1", PHONE.undoBlocked))).toBeTruthy();
  expect(patches(sent)).toEqual([{ status: "messaged" }, { next_follow_up_on: null }]);
  await held.answer(0, { status: 200, data: { ...messaged, next_follow_up_on: null } });
});

it("leaves an old Undo alone when the same person is changed on another screen", async () => {
  const held = heldReplies();
  const companyId = "00000000-0000-4000-8000-000000000001";
  const company = companyRecord({ id: companyId, name: "Test Company 1" });
  const first = personRecord({ id: "p-1", company_id: companyId, name: "Test Person 1", status: "requested", next_follow_up_on: "2026-12-01", follow_up_due: true });
  const messaged = { ...first, status: "messaged", next_follow_up_on: "2099-01-05", follow_up_due: false } as Person;
  let patchesSent = 0;
  let list = [first];
  const sent = servePeople([first], {
    [`GET /companies/${companyId}`]: companyDetailRoutes(company)[`GET /companies/${companyId}`],
    [`GET /companies/${companyId}/research`]: companyDetailRoutes(company)[`GET /companies/${companyId}/research`],
    "GET /applications": companyDetailRoutes(company)["GET /applications"],
    "PATCH /people/p-1": (body, params) => {
      patchesSent += 1;
      if (patchesSent > 1) return held.route(body, params);
      list = [messaged];
      return { status: 200, data: messaged };
    },
    "GET /people": () => ({ status: 200, data: { items: list, total: list.length } }),
  });
  await renderApp("/people");
  await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName("Requested", "Test Person 1") }));
  await fireEvent.press(screen.getByRole("radio", { name: "Messaged" }));
  await screen.findByRole("button", { name: PHONE.undo });

  await act(async () => router.push(`/companies/${companyId}`));
  await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName("Messaged", "Test Person 1") }));
  await fireEvent.press(screen.getByRole("radio", { name: "Closed" }));
  await fireEvent.press(screen.getByRole("button", { name: PHONE.undo }));

  expect(await screen.findByText(PHONE.named("Test Person 1", PHONE.undoBlocked))).toBeTruthy();
  expect(patches(sent)).toEqual([{ status: "messaged" }, { status: "closed" }]);
  await held.answer(0, { status: 200, data: { ...messaged, status: "closed", next_follow_up_on: null } });
});

it("marks only LinkedIn connections as 1st-degree, on the People screen and on the company screen", async () => {
  const company = companyRecord({ id: "c-1", name: "Test Company 1" });
  const connection = personRecord({ id: "p-1", company_id: "c-1", name: "Test Person 1", is_first_degree: true });
  const stranger = personRecord({ id: "p-2", company_id: "c-1", name: "Test Person 2", is_first_degree: false });
  servePeople([connection, stranger], {
    "GET /companies/c-1": companyDetailRoutes(company)["GET /companies/c-1"],
    "GET /companies/c-1/research": companyDetailRoutes(company)["GET /companies/c-1/research"],
    "GET /applications": companyDetailRoutes(company)["GET /applications"],
  });
  await renderApp("/people");

  await screen.findByTestId("people-row-p-1");
  expect(row("p-1").getByText(LINKEDIN_CONNECTION_MESSAGES.firstDegree)).toBeTruthy();
  expect(row("p-2").queryByText(LINKEDIN_CONNECTION_MESSAGES.firstDegree)).toBeNull();

  await renderCompanyDetail("c-1");
  const onCompany = within(await screen.findByTestId("person-p-1"));
  expect(onCompany.getByText(LINKEDIN_CONNECTION_MESSAGES.firstDegree)).toBeTruthy();
  expect(within(screen.getByTestId("person-p-2")).queryByText(LINKEDIN_CONNECTION_MESSAGES.firstDegree)).toBeNull();
});

it("turns the status and date buttons off on a person's card while the person is being removed", async () => {
  const held = heldReplies();
  const company = companyRecord({ id: "c-1", name: "Test Company 1" });
  servePeople([personRecord({ id: "p-1", company_id: "c-1", name: "Test Person 1", status: "requested", next_follow_up_on: "2026-12-01", follow_up_due: true })], {
    "GET /companies/c-1": companyDetailRoutes(company)["GET /companies/c-1"],
    "GET /companies/c-1/research": companyDetailRoutes(company)["GET /companies/c-1/research"],
    "GET /applications": companyDetailRoutes(company)["GET /applications"],
    "DELETE /people/p-1": held.route,
  });
  await renderCompanyDetail("c-1");

  await fireEvent.press(await screen.findByRole("button", { name: PERSON_MESSAGES.removeLabel("Test Person 1") }));
  await act(async () => alertButton(PERSON_MESSAGES.remove).onPress?.());

  const status = screen.getByRole("button", { name: PHONE.spokenName("Requested", "Test Person 1") });
  expect(status.props.accessibilityState).toMatchObject({ disabled: true });
  expect(screen.getByRole("button", { name: PHONE.spokenName(`${MESSAGES.due} ${MESSAGES.followUpOn(formatCalendarDate("2026-12-01"))}`, "Test Person 1") }).props.accessibilityState).toMatchObject({ disabled: true });
  await held.answer(0, { status: 204 });
});

/** A PATCH /people/p-1 the test can change behind the app's back, as another device would. */
function storedPerson(initial: Person) {
  let stored = initial;
  return {
    route: ((body) => {
      const { reply, saved } = applyPersonPatch(stored, body);
      if (saved !== null) stored = saved;
      return reply;
    }) as FakeRoute,
    changeElsewhere: (change: Partial<Person>) => {
      stored = { ...stored, ...change, updated_at: nextPersonVersion() };
      return stored;
    },
    now: () => stored,
  };
}

const sentOn = (sent: ReturnType<typeof serve>) => sent.filter(({ route }) => route === "PATCH /people/p-1").map(({ body }) => body.expected_updated_at);

it("sends a status change on the card's version, and its Undo on the version the change returned", async () => {
  const person = storedPerson(SAM);
  const sent = servePeople([SAM], { "PATCH /people/p-1": person.route });
  await renderApp("/people");
  await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName("Requested", "Test Person 1") }));
  await fireEvent.press(screen.getByRole("radio", { name: "Messaged" }));
  await screen.findByRole("button", { name: PHONE.undo });
  const changed = person.now().updated_at;

  await fireEvent.press(await screen.findByRole("button", { name: PHONE.undo }));

  expect(await screen.findByText(PHONE.named("Test Person 1", PHONE.undone))).toBeTruthy();
  expect(sentOn(sent)).toEqual([SAM.updated_at, changed]);
  expect(person.now().status).toBe("requested");
});

it("refuses an Undo once the person was changed on another device, says so, and leaves that change", async () => {
  const person = storedPerson(SAM);
  servePeople([SAM], { "PATCH /people/p-1": person.route });
  await renderApp("/people");
  await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName("Requested", "Test Person 1") }));
  await fireEvent.press(screen.getByRole("radio", { name: "Messaged" }));
  await screen.findByRole("button", { name: PHONE.undo });
  person.changeElsewhere({ status: "connected" });

  await fireEvent.press(await screen.findByRole("button", { name: PHONE.undo }));

  expect(await screen.findByText(PHONE.named("Test Person 1", PERSON_MESSAGES.changedElsewhere))).toBeTruthy();
  expect(person.now().status).toBe("connected");
});

it("refuses a status already set on another device, offers no Undo, and leaves that device's status and date", async () => {
  const person = storedPerson(SAM);
  const sent = servePeople([SAM], { "PATCH /people/p-1": person.route });
  await renderApp("/people");
  await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName("Requested", "Test Person 1") }));
  // The website moves them on and sets a follow-up day; this card still shows them as they were.
  person.changeElsewhere({ status: "messaged" });
  person.changeElsewhere({ next_follow_up_on: "2031-05-05" });

  // The same status the website set: nothing to save on the card's version, so nothing to undo.
  await fireEvent.press(screen.getByRole("radio", { name: "Messaged" }));

  expect(await screen.findByText(PHONE.named("Test Person 1", PERSON_MESSAGES.changedElsewhere))).toBeTruthy();
  expect(screen.queryByRole("button", { name: PHONE.undo })).toBeNull();
  expect(sentOn(sent)).toEqual([SAM.updated_at]);
  expect(person.now()).toMatchObject({ status: "messaged", next_follow_up_on: "2031-05-05" });
});

it("says a follow-up date changed elsewhere, shows that date, and saves again on its version", async () => {
  const person = storedPerson(SAM);
  const sent = servePeople([SAM], { "PATCH /people/p-1": person.route });
  await renderApp("/people");
  await fireEvent.press(await screen.findByRole("button", { name: new RegExp(`^Due Follow up .*, Test Person 1$`) }));
  const elsewhere = person.changeElsewhere({ next_follow_up_on: "2099-03-01" });
  await fireEvent.press(screen.getByRole("button", { name: "Clear follow-up date" }));
  await fireEvent.press(screen.getByRole("button", { name: MESSAGES.save }));

  expect(await screen.findByText(PERSON_MESSAGES.changedElsewhere)).toBeTruthy();
  expect(screen.getByText(new RegExp(formatCalendarDate("2099-03-01")))).toBeTruthy();

  await fireEvent.press(screen.getByRole("button", { name: "Clear follow-up date" }));
  await fireEvent.press(screen.getByRole("button", { name: MESSAGES.save }));
  await waitFor(() => expect(screen.queryByRole("button", { name: MESSAGES.save })).toBeNull());
  expect(sentOn(sent)).toEqual([SAM.updated_at, elsewhere.updated_at]);
  expect(person.now().next_follow_up_on).toBeNull();
});
