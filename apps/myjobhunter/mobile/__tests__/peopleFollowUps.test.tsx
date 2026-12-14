/** Outreach status and follow-ups: the Dashboard's count, the People screen and its choice and date sheets. */
import { baseApi } from "@platform/core/store/baseApi";
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { formatCalendarDate } from "@myjobhunter/api-client/utils/formatCalendarDate";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { storeSession, tokens } from "@platform/mobile/test-support/storedSession";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { store } from "../src/lib/store";
import { EMPTY_BOARD } from "../test-support/emptyBoard";
import { personRecord } from "../test-support/personRecord";
import { renderApp } from "../test-support/renderApp";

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
  name: "Sam Lee",
  role: "recruiter",
  status: "requested",
  next_follow_up_on: "2026-12-01",
  follow_up_due: true,
});
const ADA = personRecord({ id: "p-2", company_id: "c-1", name: "Ada Byron" });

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
      const next = { ...people[0], ...body } as Person;
      // As the server does: messaging schedules a follow-up, and a later day isn't due.
      if (body.status === "messaged") next.next_follow_up_on = "2099-01-05";
      next.follow_up_due = next.next_follow_up_on !== null && next.next_follow_up_on <= "2026-12-14";
      people = people.map((person) => (person.id === next.id ? next : person));
      return { status: 200, data: next };
    },
    ...writes,
  });
}

const patches = (sent: ReturnType<typeof serve>) => sent.filter(({ route }) => route === "PATCH /people/p-1").map(({ body }) => body);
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
  const sent = servePeople([ADA]);
  await renderApp();
  await waitFor(() => expect(sent.some(({ route }) => route === "GET /people")).toBe(true));

  expect(screen.queryByRole("button", { name: /follow-ups? due today/ })).toBeNull();
});

it("changes a status from the choice sheet and moves the person out of Due", async () => {
  const sent = servePeople([SAM, ADA]);
  await renderApp("/people");

  await fireEvent.press(await screen.findByRole("button", { name: MESSAGES.statusLabel("Requested", "Sam Lee") }));
  await fireEvent.press(screen.getByRole("radio", { name: "Messaged" }));

  expect(await screen.findByText(MESSAGES.nothingDue)).toBeTruthy();
  expect(screen.getByText(MESSAGES.statusSavedWithDay("Messaged", formatCalendarDate("2099-01-05")))).toBeTruthy();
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
  await fireEvent.press(await screen.findByRole("button", { name: /^Follow-up date for Sam Lee/ }));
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
