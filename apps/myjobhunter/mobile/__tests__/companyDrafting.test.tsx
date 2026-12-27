/** Drafting from a company's screen: the sheet reads the person from that company's list, not from another cached list. */
import { CONNECTION_NOTE_MAX_LENGTH } from "@myjobhunter/api-client/constants/outreachDraftLimits";
import { OUTREACH_DRAFT_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import { peopleApi } from "@myjobhunter/api-client/store/peopleApi";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { storeSession } from "@platform/mobile/test-support/storedSession";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import { Alert } from "react-native";
import { PHONE_PEOPLE_MESSAGES as PHONE } from "../src/constants/people";
import { store } from "../src/lib/store";
import { companyDetailRoutes } from "../test-support/companyDetailRoutes";
import { companyRecord } from "../test-support/companyRecord";
import { heldReplies } from "../test-support/heldReplies";
import { personRecord } from "../test-support/personRecord";
import { renderCompanyDetail } from "../test-support/renderCompanyDetail";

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
jest.mock("expo-router", () => ({ router: { back: jest.fn(), canGoBack: () => true, push: jest.fn() }, usePreventRemove: jest.fn() }));

const COMPANY = companyRecord({ id: "c-1", name: "Acme" });
const SAM = personRecord({ id: "p-1", company_id: COMPANY.id, name: "Sam Lee", connection_note: "Old note" });
const clipboard = jest.mocked(Clipboard.setStringAsync);
const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
afterAll(() => alert.mockRestore());

beforeEach(() => {
  storedItems.clear();
  storeSession();
  jest.clearAllMocks();
  clipboard.mockResolvedValue(true);
  store.dispatch(baseApi.util.resetApiState());
});

const ANSWER = (text: string) => ({ status: 200, data: { text, length: text.length, limit: CONNECTION_NOTE_MAX_LENGTH, person: { ...SAM, connection_note: text, updated_at: "2026-11-02T00:00:00.000001Z" } } });

/** The company's people as the server holds them now; `set` is a change made elsewhere, such as on the website. */
function servePeople(writes: Record<string, ReturnType<typeof heldReplies>["route"]> = {}) {
  let people: Person[] = [SAM];
  const sent = serve({
    ...companyDetailRoutes(COMPANY),
    "GET /people": () => ({ status: 200, data: { items: people, total: people.length } }),
    ...writes,
  });
  return { sent, set: (change: Partial<Person>) => (people = people.map((person) => ({ ...person, ...change }))) };
}

const openDrafting = async () => {
  await fireEvent.press(await screen.findByRole("button", { name: PHONE.spokenName(MESSAGES.open, "Sam Lee") }));
  await screen.findByText(MESSAGES.title("Sam Lee"));
};
const noteField = () => screen.getByPlaceholderText(MESSAGES.notePlaceholder);

describe("drafting from a company's screen", () => {
  it("shows what was changed on the website, not an older copy in the full People list", async () => {
    const { sent, set } = servePeople();
    // The People tab loaded the list earlier and stays mounted, so its cached copy is the older one.
    await act(async () => {
      await store.dispatch(peopleApi.endpoints.listPeople.initiate()).unwrap();
    });
    set({ connection_note: "Changed on the website" });
    await renderCompanyDetail(COMPANY.id);

    await openDrafting();

    expect(screen.getByDisplayValue("Changed on the website")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.copy }));
    await waitFor(() => expect(clipboard).toHaveBeenCalledWith("Changed on the website"));
    expect(sent.filter(({ route }) => route.startsWith("PATCH"))).toEqual([]);
  });

  it("shows an answer that landed while the sheet was closed, with no full People list cached and the reload still on its way", async () => {
    const held = heldReplies();
    const reload = heldReplies();
    let isHolding = false;
    const sent = serve({
      ...companyDetailRoutes(COMPANY),
      "GET /people": (...args) => (isHolding ? reload.route(...args) : { status: 200, data: { items: [{ ...SAM, connection_note: null }], total: 1 } }),
      "POST /people/p-1/draft": held.route,
    });
    await renderCompanyDetail(COMPANY.id);
    await openDrafting();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.write }));
    await screen.findByTestId("draft-wait");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.close }));
    await waitFor(() => expect(screen.queryByText(MESSAGES.title("Sam Lee"))).toBeNull());
    isHolding = true;
    await held.answer(0, ANSWER("Hello Sam"));

    await openDrafting();

    expect(noteField().props.value).toBe("Hello Sam");
    expect(sent.filter(({ route }) => route.endsWith("/draft"))).toHaveLength(1);
    // The reload held while the answer landed is let go, so no request outlives the test.
    await reload.answerAll({ status: 200, data: { items: [{ ...SAM, connection_note: "Hello Sam" }], total: 1 } });
  });
});
