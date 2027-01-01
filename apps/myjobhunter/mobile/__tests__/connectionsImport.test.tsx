/** Importing LinkedIn's connections export from the People screen: pick, check, confirm a replacement, send, and what follows. */
import "@platform/mobile/test-support/reactNativeFormData";
import { FOLLOW_UP_MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { LINKEDIN_CONNECTION_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { LINKEDIN_UPLOAD_MAX_BYTES } from "@myjobhunter/api-client/constants/linkedInUploadLimits";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { formatShortDate } from "@myjobhunter/api-client/utils/formatShortDate";
import { baseApi } from "@platform/core/store/baseApi";
import { alertButton } from "@platform/mobile/test-support/alertButton";
import { fakeFiles, resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { storeSession, tokens } from "@platform/mobile/test-support/storedSession";
import { timeOutPostsTo } from "@platform/mobile/test-support/timeOutWrites";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import ReactNative, { AccessibilityInfo, Alert, FlatList } from "react-native";
import { PHONE_CONNECTIONS_MESSAGES as PHONE } from "../src/constants/connections";
import { PHONE_PEOPLE_MESSAGES } from "../src/constants/people";
import { store } from "../src/lib/store";
import { EMPTY_BOARD } from "../test-support/emptyBoard";
import { heldReplies } from "../test-support/heldReplies";
import { pickerHeldOpen } from "../test-support/pickerHeldOpen";
import { patchFields } from "@myjobhunter/api-client/__tests__/support/personPatch";
import { personRecord } from "../test-support/personRecord";
import { renderApp } from "../test-support/renderApp";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));

const IMPORTED_AT = "2026-12-10T12:00:00Z";
const IMPORTED_ON = formatShortDate(IMPORTED_AT);
const FILE = "file:///cache/Connections.csv";
const OTHER_FILE = "file:///cache/Basic_LinkedInDataExport.zip";
const ADA = personRecord({ id: "p-1", company_id: "c-1", name: "Test Person 1", status: "requested", next_follow_up_on: "2026-12-01", follow_up_due: true });
const SAM = personRecord({ id: "p-2", company_id: "c-1", name: "Test Person 2" });

const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
afterAll(() => alert.mockRestore());

beforeEach(() => {
  storedItems.clear();
  storeSession();
  jest.clearAllMocks();
  jest.mocked(DocumentPicker.getDocumentAsync).mockReset();
  resetFakeFiles([FILE, OTHER_FILE]);
  store.dispatch(baseApi.util.resetApiState());
});

interface Server {
  /** How many connections the server holds, and who is first-degree among the saved people. */
  held: { count: number; firstDegree: boolean };
  sent: ReturnType<typeof serve>;
}

function serveConnections(held: Server["held"], routes: Record<string, FakeRoute> = {}): Server {
  const people = (): Person[] => [ADA, SAM].map((person) => ({ ...person, is_first_degree: held.firstDegree && person.id === "p-1" }));
  const sent = serve({
    "POST /auth/mobile/refresh": () => ({ status: 200, data: tokens(1) }),
    ...EMPTY_BOARD,
    "GET /people": () => ({ status: 200, data: { items: people(), total: 2 } }),
    "PATCH /people/p-1": (body) => ({ status: 200, data: { ...ADA, ...patchFields(body), follow_up_due: false } }),
    "GET /linkedin-connections/summary": () => ({ status: 200, data: { count: held.count, imported_at: held.count > 0 ? IMPORTED_AT : null } }),
    "POST /linkedin-connections/import": () => {
      held.count = 2;
      held.firstDegree = true;
      return { status: 200, data: { imported: 2, skipped: 1 } };
    },
    "DELETE /linkedin-connections": () => {
      held.count = 0;
      held.firstDegree = false;
      return { status: 204 };
    },
    ...routes,
  });
  return { held, sent };
}

function pick(asset: Partial<DocumentPicker.DocumentPickerAsset> & Pick<DocumentPicker.DocumentPickerAsset, "name">): void {
  jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [{ uri: `file:///cache/${asset.name}`, lastModified: 0, mimeType: "text/csv", size: 2048, ...asset }],
  });
}

/** The button pressed twice in one go: the screen hasn't redrawn between the taps, so only the hook's guard can stop the second. */
async function pressTwiceBeforeRedraw(label: string): Promise<void> {
  const { onClick } = (await button(label)).props as { onClick?: () => void };
  if (!onClick) throw new Error(`${label} has no press handler`);
  await act(async () => {
    onClick();
    onClick();
  });
}

const importsSent = (server: Server) => server.sent.filter(({ route }) => route === "POST /linkedin-connections/import");
const button = (name: string) => screen.findByRole("button", { name });

async function openPeople(): Promise<void> {
  await renderApp("/people");
  await screen.findByTestId("connections-card");
}

async function openPeopleFromMore(): Promise<void> {
  await renderApp("/more");
  await fireEvent.press(await screen.findByRole("button", { name: "People" }));
  await screen.findByTestId("connections-card");
}

async function leavePeople(): Promise<void> {
  await act(async () => router.back());
  await waitFor(() => expect(screen.queryByTestId("connections-card")).toBeNull());
}

describe("importing for the first time", () => {
  it("sends the picked file, says what came in, reloads the people and shows the first-degree badge", async () => {
    const server = serveConnections({ count: 0, firstDegree: false });
    await openPeople();
    expect(screen.getByText(MESSAGES.intro)).toBeTruthy();
    expect(screen.getByText(`1. ${MESSAGES.steps[0]}`)).toBeTruthy();
    expect(screen.queryByText(MESSAGES.firstDegree)).toBeNull();

    pick({ name: "Connections.csv" });
    await fireEvent.press(await button(MESSAGES.choose));

    expect(DocumentPicker.getDocumentAsync).toHaveBeenCalledWith({ type: ["*/*"], copyToCacheDirectory: true });
    expect(await screen.findByText(MESSAGES.imported(2, 1))).toBeTruthy();
    expect(importsSent(server)).toHaveLength(1);
    expect((importsSent(server)[0].data as FormData).getAll("file")).toEqual([{ uri: FILE, name: "Connections.csv", type: "text/csv" }]);
    expect(await screen.findByText(MESSAGES.count(2, IMPORTED_ON))).toBeTruthy();
    expect(screen.getByText(MESSAGES.skipped(1))).toBeTruthy();
    expect(await screen.findByText(MESSAGES.firstDegree)).toBeTruthy();
    // The phone's copy of the file is gone once it is sent.
    expect(fakeFiles()).toEqual([OTHER_FILE]);
  });

  it("does nothing when the picker is closed without a file", async () => {
    const server = serveConnections({ count: 0, firstDegree: false });
    await openPeople();
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValueOnce({ canceled: true, assets: null });

    await fireEvent.press(await button(MESSAGES.choose));

    await waitFor(() => expect(screen.getByRole("button", { name: MESSAGES.choose })).toBeEnabled());
    expect(importsSent(server)).toHaveLength(0);
    expect(screen.queryByTestId("connections-problem")).toBeNull();
  });

  it("shows a progress note and keeps every button off while the file is sent, and a second tap sends nothing more", async () => {
    const held = heldReplies();
    const server = serveConnections({ count: 0, firstDegree: false }, { "POST /linkedin-connections/import": held.route });
    await openPeople();
    pick({ name: "Connections.csv" });
    await button(MESSAGES.choose);

    await pressTwiceBeforeRedraw(MESSAGES.choose);

    expect(await screen.findByTestId("connections-importing")).toBeTruthy();
    expect(screen.getByText(PHONE.importingBody)).toBeTruthy();
    expect(screen.queryByRole("button", { name: MESSAGES.choose })).toBeNull();
    expect(screen.queryByRole("button", { name: MESSAGES.remove })).toBeNull();
    expect(DocumentPicker.getDocumentAsync).toHaveBeenCalledTimes(1);
    expect(importsSent(server)).toHaveLength(1);

    await held.answer(0, { status: 200, data: { imported: 2, skipped: 0 } });
    expect(await screen.findByText(MESSAGES.imported(2, 0))).toBeTruthy();
    expect(screen.queryByTestId("connections-importing")).toBeNull();
  });
});

describe("checking the file before it is sent", () => {
  it.each([
    ["a file of another type", { name: "contacts.xlsx", mimeType: "application/vnd.ms-excel" }, MESSAGES.wrongType],
    ["a file over the limit", { name: "Connections.csv", size: LINKEDIN_UPLOAD_MAX_BYTES + 1 }, `${MESSAGES.tooLarge} ${PHONE.unzipHint}`],
    ["an empty file", { name: "Connections.csv", size: 0 }, MESSAGES.emptyFile],
  ])("refuses %s without sending anything, and lets go of the copy", async (_label, asset, message) => {
    const server = serveConnections({ count: 0, firstDegree: false });
    await openPeople();
    pick(asset);
    // The picked copy is on the phone's disk, so letting go of it is something that can be seen.
    resetFakeFiles([OTHER_FILE, `file:///cache/${asset.name}`]);

    await fireEvent.press(await button(MESSAGES.choose));

    expect(await screen.findByText(message)).toBeTruthy();
    expect(importsSent(server)).toHaveLength(0);
    expect(fakeFiles()).toEqual([OTHER_FILE]);
    expect(screen.getByRole("button", { name: MESSAGES.choose })).toBeEnabled();
  });

  it("accepts a file exactly at the limit, named in capitals, whatever type the phone calls it", async () => {
    const server = serveConnections({ count: 0, firstDegree: false });
    await openPeople();
    pick({ name: "EXPORT.ZIP", mimeType: "application/octet-stream", size: LINKEDIN_UPLOAD_MAX_BYTES });

    await fireEvent.press(await button(MESSAGES.choose));

    await waitFor(() => expect(importsSent(server)).toHaveLength(1));
  });

  it("reads a refusal out each time, even for the same kind of file twice in a row", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    try {
      serveConnections({ count: 0, firstDegree: false });
      await openPeople();
      announce.mockClear();

      for (const name of ["a.xlsx", "b.xlsx"]) {
        pick({ name });
        await fireEvent.press(await button(MESSAGES.choose));
        await screen.findByText(MESSAGES.wrongType);
      }

      expect(announce.mock.calls.filter(([message]) => message === MESSAGES.wrongType)).toHaveLength(2);
    } finally {
      announce.mockRestore();
    }
  });

  it("clears the refusal when a good file is picked next", async () => {
    serveConnections({ count: 0, firstDegree: false });
    await openPeople();
    pick({ name: "contacts.xlsx" });
    await fireEvent.press(await button(MESSAGES.choose));
    await screen.findByText(MESSAGES.wrongType);

    pick({ name: "Connections.csv" });
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.choose }));

    await screen.findByText(MESSAGES.imported(2, 1));
    expect(screen.queryByText(MESSAGES.wrongType)).toBeNull();
  });
});

describe("replacing an earlier import", () => {
  it("shows the file and what it replaces, and sends only after Import this file", async () => {
    const server = serveConnections({ count: 5, firstDegree: false });
    await openPeople();
    expect(await screen.findByText(MESSAGES.count(5, IMPORTED_ON))).toBeTruthy();

    pick({ name: "Connections.csv", size: 2048 });
    await fireEvent.press(await button(MESSAGES.replace));

    expect(await screen.findByText(PHONE.fileLine("Connections.csv", "2.0 KB"))).toBeTruthy();
    expect(screen.getByText(PHONE.replaces(5, IMPORTED_ON))).toBeTruthy();
    expect(importsSent(server)).toHaveLength(0);

    await fireEvent.press(screen.getByRole("button", { name: PHONE.importFile }));

    expect(await screen.findByText(MESSAGES.imported(2, 1))).toBeTruthy();
    expect(importsSent(server)).toHaveLength(1);
    expect(fakeFiles()).toEqual([OTHER_FILE]);
  });

  it("sends once when Import this file is pressed twice before the screen redraws", async () => {
    const held = heldReplies();
    const server = serveConnections({ count: 5, firstDegree: false }, { "POST /linkedin-connections/import": held.route });
    await openPeople();
    pick({ name: "Connections.csv" });
    await fireEvent.press(await button(MESSAGES.replace));
    await button(PHONE.importFile);

    await pressTwiceBeforeRedraw(PHONE.importFile);

    await screen.findByTestId("connections-importing");
    expect(importsSent(server)).toHaveLength(1);
    await held.answer(0, { status: 200, data: { imported: 2, skipped: 0 } });
    await screen.findByText(MESSAGES.imported(2, 0));
  });

  it("lets go of the first file when another is chosen, and of the last when cancelled", async () => {
    const server = serveConnections({ count: 5, firstDegree: false });
    await openPeople();
    pick({ name: "Connections.csv" });
    await fireEvent.press(await button(MESSAGES.replace));
    await screen.findByTestId("connections-ready");

    pick({ name: "Basic_LinkedInDataExport.zip", mimeType: "application/zip" });
    await fireEvent.press(screen.getByRole("button", { name: PHONE.chooseAnother }));
    await screen.findByText(PHONE.fileLine("Basic_LinkedInDataExport.zip", "2.0 KB"));
    expect(fakeFiles()).toEqual([OTHER_FILE]);

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.cancel }));

    expect(screen.queryByTestId("connections-ready")).toBeNull();
    expect(fakeFiles()).toEqual([]);
    expect(importsSent(server)).toHaveLength(0);
    expect(screen.getByRole("button", { name: MESSAGES.replace })).toBeEnabled();
  });

  it("shows a refusal of the second file beside the first, which stays ready", async () => {
    serveConnections({ count: 5, firstDegree: false });
    await openPeople();
    pick({ name: "Connections.csv" });
    await fireEvent.press(await button(MESSAGES.replace));
    await screen.findByTestId("connections-ready");

    pick({ name: "notes.pdf" });
    await fireEvent.press(screen.getByRole("button", { name: PHONE.chooseAnother }));

    expect(await screen.findByText(MESSAGES.wrongType)).toBeTruthy();
    expect(screen.getByTestId("connections-ready")).toBeTruthy();
  });

  it("keeps the earlier import's count on screen when the new file is refused by the server", async () => {
    const server = serveConnections({ count: 5, firstDegree: false }, { "POST /linkedin-connections/import": () => ({ status: 400, data: { detail: "I found no connections in that file, so nothing was changed." } }) });
    await openPeople();
    pick({ name: "Connections.csv" });
    await fireEvent.press(await button(MESSAGES.replace));
    await fireEvent.press(await button(PHONE.importFile));

    expect(await screen.findByText(`${MESSAGES.importFailed}: I found no connections in that file, so nothing was changed.`)).toBeTruthy();
    expect(screen.getByText(MESSAGES.count(5, IMPORTED_ON))).toBeTruthy();
    expect(importsSent(server)).toHaveLength(1);
    expect(fakeFiles()).toEqual([OTHER_FILE]);
    expect(screen.getByRole("button", { name: MESSAGES.replace })).toBeEnabled();
  });
});

describe("when the import fails", () => {
  it("says the server's reason and lets go of the file", async () => {
    serveConnections({ count: 0, firstDegree: false }, { "POST /linkedin-connections/import": () => ({ status: 415, data: { detail: MESSAGES.wrongType } }) });
    await openPeople();
    pick({ name: "Connections.csv" });

    await fireEvent.press(await button(MESSAGES.choose));

    expect(await screen.findByText(`${MESSAGES.importFailed}: ${MESSAGES.wrongType}`)).toBeTruthy();
    expect(fakeFiles()).toEqual([OTHER_FILE]);
  });

  it("does not repeat a server fault's own words", async () => {
    serveConnections({ count: 0, firstDegree: false }, { "POST /linkedin-connections/import": () => ({ status: 500, data: { detail: "Traceback: boom" } }) });
    await openPeople();
    pick({ name: "Connections.csv" });

    await fireEvent.press(await button(MESSAGES.choose));

    expect(await screen.findByText(`${MESSAGES.importFailed}. ${PHONE.tryAgainOffer}`)).toBeTruthy();
    expect(screen.queryByText(/Traceback/)).toBeNull();
  });

  it("says so at the rate limit", async () => {
    serveConnections({ count: 0, firstDegree: false }, { "POST /linkedin-connections/import": () => ({ status: 429, data: { detail: "Too many requests" } }) });
    await openPeople();
    pick({ name: "Connections.csv" });

    await fireEvent.press(await button(MESSAGES.choose));

    expect(await screen.findByText(MESSAGES.rateLimited)).toBeTruthy();
  });

  it("keeps the file when no answer came back, reloads what it shows, and sends the same file again", async () => {
    const server = serveConnections({ count: 0, firstDegree: false });
    await openPeople();
    timeOutPostsTo(/linkedin-connections\/import/);
    pick({ name: "Connections.csv" });

    await fireEvent.press(await button(MESSAGES.choose));

    // The server saved it before the answer was lost: the summary and the people are read again.
    expect(await screen.findByText(MESSAGES.noAnswer)).toBeTruthy();
    expect(await screen.findByText(MESSAGES.count(2, IMPORTED_ON))).toBeTruthy();
    expect(await screen.findByText(MESSAGES.firstDegree)).toBeTruthy();
    expect(fakeFiles()).toContain(FILE);

    await fireEvent.press(screen.getByRole("button", { name: PHONE.retryWithFile }));

    await waitFor(() => expect(importsSent(server)).toHaveLength(2));
    expect((importsSent(server)[1].data as FormData).getAll("file")).toEqual((importsSent(server)[0].data as FormData).getAll("file"));
  });

  it("sends the kept file once when Try again is pressed twice before the screen redraws", async () => {
    const server = serveConnections({ count: 0, firstDegree: false });
    await openPeople();
    timeOutPostsTo(/linkedin-connections\/import/);
    pick({ name: "Connections.csv" });
    await fireEvent.press(await button(MESSAGES.choose));
    await button(PHONE.retryWithFile);

    await pressTwiceBeforeRedraw(PHONE.retryWithFile);

    await waitFor(() => expect(importsSent(server)).toHaveLength(2));
    await screen.findByText(MESSAGES.noAnswer);
    expect(importsSent(server)).toHaveLength(2);
  });

  it("lets go of a kept file when it is cancelled", async () => {
    serveConnections({ count: 0, firstDegree: false });
    await openPeople();
    timeOutPostsTo(/linkedin-connections\/import/);
    pick({ name: "Connections.csv" });
    await fireEvent.press(await button(MESSAGES.choose));
    await screen.findByText(MESSAGES.noAnswer);

    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.cancel }));

    expect(fakeFiles()).toEqual([OTHER_FILE]);
    expect(screen.queryByText(MESSAGES.noAnswer)).toBeNull();
  });
});

describe("leaving the screen", () => {
  it("lets go of the file once a send that was running ends, and never sends it twice", async () => {
    const held = heldReplies();
    const server = serveConnections({ count: 0, firstDegree: false }, { "POST /linkedin-connections/import": held.route });
    await openPeopleFromMore();
    pick({ name: "Connections.csv" });
    await fireEvent.press(await button(MESSAGES.choose));
    await screen.findByTestId("connections-importing");

    await leavePeople();
    expect(fakeFiles()).toContain(FILE);
    await held.answer(0, { status: 200, data: { imported: 2, skipped: 0 } });

    await waitFor(() => expect(fakeFiles()).toEqual([OTHER_FILE]));
    expect(importsSent(server)).toHaveLength(1);
  });

  it("lets go of a chosen file waiting for the go-ahead", async () => {
    serveConnections({ count: 5, firstDegree: false });
    await openPeopleFromMore();
    pick({ name: "Connections.csv" });
    await fireEvent.press(await button(MESSAGES.replace));
    await screen.findByTestId("connections-ready");

    await leavePeople();

    expect(fakeFiles()).toEqual([OTHER_FILE]);
  });

  it("lets go of a file whose answer was lost after the screen was left, since there's no screen to send it again from", async () => {
    const held = heldReplies();
    const server = serveConnections({ count: 0, firstDegree: false }, { "POST /linkedin-connections/import": held.route });
    await openPeopleFromMore();
    timeOutPostsTo(/linkedin-connections\/import/);
    pick({ name: "Connections.csv" });
    await fireEvent.press(await button(MESSAGES.choose));
    await screen.findByTestId("connections-importing");
    await leavePeople();

    await held.answer(0, { status: 200, data: { imported: 2, skipped: 0 } });

    await waitFor(() => expect(fakeFiles()).toEqual([OTHER_FILE]));
    expect(importsSent(server)).toHaveLength(1);
  });
});

describe("leaving while the picker is open", () => {
  it("lets go of the file that was waiting", async () => {
    serveConnections({ count: 5, firstDegree: false });
    await openPeopleFromMore();
    pick({ name: "Connections.csv" });
    await fireEvent.press(await button(MESSAGES.replace));
    await screen.findByTestId("connections-ready");
    const closePicker = pickerHeldOpen(jest.mocked(DocumentPicker.getDocumentAsync), async () => ({ canceled: true, assets: null }));
    await fireEvent.press(screen.getByRole("button", { name: PHONE.chooseAnother }));
    await leavePeople();

    await closePicker();

    expect(fakeFiles()).toEqual([OTHER_FILE]);
  });
});

describe("import and delete wait for each other", () => {
  it("keeps Delete off while the picker is open", async () => {
    serveConnections({ count: 2, firstDegree: false });
    await openPeople();
    const closePicker = pickerHeldOpen(jest.mocked(DocumentPicker.getDocumentAsync), async () => ({ canceled: true, assets: null }));

    await fireEvent.press(await button(MESSAGES.replace));

    expect(await screen.findByRole("button", { name: PHONE.choosing })).toBeDisabled();
    expect(screen.getByRole("button", { name: MESSAGES.remove })).toBeDisabled();
    await closePicker();
    await waitFor(() => expect(screen.getByRole("button", { name: MESSAGES.remove })).toBeEnabled());
  });

  it("keeps Import off while a delete is running", async () => {
    const held = heldReplies();
    serveConnections({ count: 2, firstDegree: false }, { "DELETE /linkedin-connections": held.route });
    await openPeople();
    await fireEvent.press(await button(MESSAGES.remove));
    await act(async () => alertButton(MESSAGES.remove).onPress?.());

    expect(await screen.findByRole("button", { name: MESSAGES.removing })).toBeDisabled();
    expect(screen.getByRole("button", { name: MESSAGES.replace })).toBeDisabled();
    await held.answer(0, { status: 204 });
  });
});

describe("after a delete", () => {
  it("can import again at once", async () => {
    const server = serveConnections({ count: 2, firstDegree: true });
    await openPeople();
    await fireEvent.press(await button(MESSAGES.remove));
    await act(async () => alertButton(MESSAGES.remove).onPress?.());
    await screen.findByText(MESSAGES.intro);
    pick({ name: "Connections.csv" });

    await fireEvent.press(await button(MESSAGES.choose));

    await waitFor(() => expect(importsSent(server)).toHaveLength(1));
  });
});

describe("the people list around an import", () => {
  it("puts a status back with Undo while the import runs, and the import's reload doesn't undo the undo", async () => {
    const held = heldReplies();
    const state = { count: 0, firstDegree: false };
    const server = serveConnections(state, {
      "POST /linkedin-connections/import": async (body, params) => {
        const reply = await held.route(body, params);
        Object.assign(state, { count: 2, firstDegree: true });
        return reply;
      },
    });
    await openPeople();
    await fireEvent.press(await screen.findByRole("button", { name: PHONE_PEOPLE_MESSAGES.spokenName("Requested", "Test Person 1") }));
    await fireEvent.press(screen.getByRole("radio", { name: "Messaged" }));
    const undo = await screen.findByRole("button", { name: PHONE_PEOPLE_MESSAGES.undo });
    pick({ name: "Connections.csv" });
    await fireEvent.press(await button(MESSAGES.choose));
    await screen.findByTestId("connections-importing");

    await fireEvent.press(undo);
    expect(await screen.findByText(PHONE_PEOPLE_MESSAGES.named("Test Person 1", PHONE_PEOPLE_MESSAGES.undone))).toBeTruthy();
    await held.answer(0, { status: 200, data: { imported: 2, skipped: 1 } });

    expect(await screen.findByText(MESSAGES.imported(2, 1))).toBeTruthy();
    expect(await screen.findByText(MESSAGES.firstDegree)).toBeTruthy();
    expect(screen.getByRole("button", { name: PHONE_PEOPLE_MESSAGES.spokenName("Requested", "Test Person 1") })).toBeTruthy();
    const patches = server.sent.filter(({ route }) => route === "PATCH /people/p-1").map(({ body }) => patchFields(body));
    expect(patches).toEqual([{ status: "messaged" }, { status: "requested", next_follow_up_on: "2026-12-01" }]);
  });
});

describe("deleting the imported connections", () => {
  it("asks first, deletes, and goes back to the intro with the badge gone", async () => {
    const server = serveConnections({ count: 2, firstDegree: true });
    await openPeople();
    expect(await screen.findByText(MESSAGES.firstDegree)).toBeTruthy();

    await fireEvent.press(await button(MESSAGES.remove));
    expect(server.sent.some(({ route }) => route === "DELETE /linkedin-connections")).toBe(false);
    await act(async () => alertButton(MESSAGES.remove).onPress?.());

    expect(await screen.findByText(MESSAGES.removed)).toBeTruthy();
    expect(await screen.findByText(MESSAGES.intro)).toBeTruthy();
    expect(screen.queryByRole("button", { name: MESSAGES.remove })).toBeNull();
    await waitFor(() => expect(screen.queryByText(MESSAGES.firstDegree)).toBeNull());
  });
});

describe("loading the summary", () => {
  it("shows a skeleton, then a retry when it can't load, then the card", async () => {
    let failing = true;
    serveConnections({ count: 0, firstDegree: false }, { "GET /linkedin-connections/summary": () => (failing ? { status: 500 } : { status: 200, data: { count: 0, imported_at: null } }) });
    await renderApp("/people");

    expect(await screen.findByText(MESSAGES.loadFailed)).toBeTruthy();
    failing = false;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.retry }));

    expect(await screen.findByText(MESSAGES.intro)).toBeTruthy();
    expect(screen.queryByText(MESSAGES.loadFailed)).toBeNull();
  });

  it("opens the steps when nothing is imported and folds them once something is", async () => {
    serveConnections({ count: 2, firstDegree: false });
    await openPeople();
    await screen.findByText(MESSAGES.count(2, IMPORTED_ON));

    expect(screen.queryByText(`1. ${MESSAGES.steps[0]}`)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.stepsHeading }));

    expect(screen.getByText(`1. ${MESSAGES.steps[0]}`)).toBeTruthy();
    expect(screen.getByText(MESSAGES.privacy)).toBeTruthy();
  });
});

describe("coming back to People while something is still running", () => {
  async function reopenPeople(): Promise<void> {
    await leavePeople();
    await fireEvent.press(await screen.findByRole("button", { name: "People" }));
    await screen.findByTestId("connections-card");
  }

  it("shows the import as running, keeps Delete, Replace and a second import away, and says the result once", async () => {
    const held = heldReplies();
    const state = { count: 5, firstDegree: false };
    const server = serveConnections(state, {
      "POST /linkedin-connections/import": async (body, params) => {
        const reply = await held.route(body, params);
        Object.assign(state, { count: 2, firstDegree: true });
        return reply;
      },
    });
    await openPeopleFromMore();
    pick({ name: "Connections.csv" });
    await fireEvent.press(await button(MESSAGES.replace));
    await fireEvent.press(await button(PHONE.importFile));
    await screen.findByTestId("connections-importing");

    await reopenPeople();

    expect(await screen.findByTestId("connections-importing")).toBeTruthy();
    expect(screen.queryByRole("button", { name: MESSAGES.remove })).toBeNull();
    expect(screen.queryByRole("button", { name: MESSAGES.replace })).toBeNull();
    expect(importsSent(server)).toHaveLength(1);

    await held.answer(0, { status: 200, data: { imported: 2, skipped: 0 } });

    expect(await screen.findByText(MESSAGES.count(2, IMPORTED_ON))).toBeTruthy();
    expect(screen.queryByTestId("connections-importing")).toBeNull();
    expect(screen.getAllByText(MESSAGES.imported(2, 0))).toHaveLength(1);
    expect(screen.getByRole("button", { name: MESSAGES.remove })).toBeEnabled();
    expect(importsSent(server)).toHaveLength(1);
  });

  async function startImportThenReopen(held: ReturnType<typeof heldReplies>): Promise<Server> {
    const server = serveConnections({ count: 5, firstDegree: false }, { "POST /linkedin-connections/import": held.route });
    await openPeopleFromMore();
    pick({ name: "Connections.csv" });
    await fireEvent.press(await button(MESSAGES.replace));
    await fireEvent.press(await button(PHONE.importFile));
    await screen.findByTestId("connections-importing");
    await reopenPeople();
    await screen.findByTestId("connections-importing");
    return server;
  }

  it("says why an import failed that was started on the earlier visit, once, and that the file has to be chosen again", async () => {
    const held = heldReplies();
    await startImportThenReopen(held);
    const reason = "Connections.csv in that .zip is too large to import.";

    await held.answer(0, { status: 413, data: { detail: reason } });

    expect(await screen.findByText(`${MESSAGES.importFailed}: ${reason}`)).toBeTruthy();
    expect(screen.getAllByText(`${MESSAGES.importFailed}: ${reason}`)).toHaveLength(1);
    await waitFor(() => expect(screen.queryByTestId("connections-importing")).toBeNull());
    expect(screen.getByText(MESSAGES.count(5, IMPORTED_ON))).toBeTruthy();
    expect(fakeFiles()).toEqual([OTHER_FILE]);
  });

  it("says the answer was lost, and that the file has to be chosen again, when that happens after the screen was left", async () => {
    const held = heldReplies();
    await startImportThenReopen(held);

    await held.answer(0, { status: 504, data: "Gateway Timeout" });

    const line = `${MESSAGES.noAnswer} ${PHONE.chooseAgainAfterLeaving}`;
    expect(await screen.findByText(line)).toBeTruthy();
    expect(screen.getAllByText(line)).toHaveLength(1);
    await waitFor(() => expect(screen.queryByTestId("connections-importing")).toBeNull());
    expect(fakeFiles()).toEqual([OTHER_FILE]);
  });

  it("keeps Replace and Delete away while a delete started on the earlier visit still runs", async () => {
    const held = heldReplies();
    const state = { count: 2, firstDegree: false };
    serveConnections(state, {
      "DELETE /linkedin-connections": async (body, params) => {
        const reply = await held.route(body, params);
        state.count = 0;
        return reply;
      },
    });
    await openPeopleFromMore();
    await fireEvent.press(await button(MESSAGES.remove));
    await act(async () => alertButton(MESSAGES.remove).onPress?.());
    await screen.findByRole("button", { name: MESSAGES.removing });

    await reopenPeople();

    expect(await screen.findByRole("button", { name: MESSAGES.removing })).toBeDisabled();
    expect(screen.getByRole("button", { name: MESSAGES.replace })).toBeDisabled();
    await held.answer(0, { status: 204 });
    expect(await screen.findByText(MESSAGES.intro)).toBeTruthy();
  });
});

describe("pulling the list down", () => {
  it("reads the connections count again as well as the people", async () => {
    const server = serveConnections({ count: 0, firstDegree: false });
    await openPeople();
    const summaryReads = () => server.sent.filter(({ route }) => route === "GET /linkedin-connections/summary").length;
    await screen.findByText(MESSAGES.intro);
    const before = summaryReads();

    await act(async () => screen.getByTestId("people-list").props.refreshControl.props.onRefresh());

    await waitFor(() => expect(summaryReads()).toBe(before + 1));
  });
});

describe("finding the import on a long list", () => {
  it("has a line above the list that scrolls to the card and takes the screen reader's cursor to its heading", async () => {
    const HANDLE = 7;
    const scrollToEnd = jest.spyOn(FlatList.prototype, "scrollToEnd").mockImplementation(() => undefined);
    const focus = jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => undefined);
    // The test renderer has no native views to hand out a handle for.
    const handle = jest.spyOn(ReactNative, "findNodeHandle").mockReturnValue(HANDLE);
    try {
      serveConnections({ count: 0, firstDegree: false });
      await openPeople();

      await fireEvent.press(await screen.findByTestId("connections-entry"));

      expect(screen.getByText(PHONE.entryPrompt)).toBeTruthy();
      expect(scrollToEnd).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(focus.mock.calls).toEqual([[HANDLE]]));
      const target = handle.mock.calls.at(-1)?.[0] as { props?: { children?: unknown } } | undefined;
      expect(target?.props?.children).toBe(MESSAGES.heading);
    } finally {
      scrollToEnd.mockRestore();
      focus.mockRestore();
      handle.mockRestore();
    }
  });

  it("is still on screen with no one saved, below the empty state", async () => {
    serveConnections({ count: 0, firstDegree: false }, { "GET /people": () => ({ status: 200, data: { items: [], total: 0 } }) });
    await openPeople();

    expect(await screen.findByText(FOLLOW_UP_MESSAGES.noneHeading)).toBeTruthy();
    expect(screen.queryByTestId("connections-entry")).toBeNull();
  });
});
