import { PRACTICE_COPY } from "@mylanguagetutor/api-client/constants/practiceCopy";
import { baseApi } from "@platform/core/store/baseApi";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { storeSession } from "@platform/mobile/test-support/storedSession";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { store } from "../src/lib/store";
import { finish, openCafe, serveConversation, serverWrites, write } from "../test-support/conversation";
import { serveTurns, turnStream } from "../test-support/fakeExpoFetch";
import { resetSpeech } from "../test-support/fakeSpeech";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo/fetch", () => jest.requireActual("../test-support/fakeExpoFetch"));
jest.mock("expo-speech", () => jest.requireActual("../test-support/fakeSpeech"));
jest.mock("expo-keep-awake", () => ({ useKeepAwake: () => {} }));

const TURN_ID = "00000002-0000-4000-8000-000000000001";

const announcePolite = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const announceAssertive = jest.spyOn(AccessibilityInfo, "announceForAccessibility");

beforeEach(() => {
  announcePolite.mockClear();
  announceAssertive.mockClear();
  storedItems.clear();
  storeSession();
  resetSpeech();
  store.dispatch(baseApi.util.resetApiState());
});

async function converseWithOneCorrection(reportRoute: () => { status: number; data?: unknown }) {
  const sent = serveConversation({ "POST /feedback/corrections": reportRoute });
  const stream = turnStream();
  serveTurns(() => ({ stream }));
  await openCafe();
  await write("Quiero un cafe");
  await serverWrites(() => {
    stream.emit("turn.started", { turn_id: TURN_ID, seq: 1 });
    stream.emit("reply.delta", { text: "¡Hola!" });
  });
  await finish(stream);
  return sent;
}

describe("flagging a correction", () => {
  it("sends the turn id and the correction's position, then says thanks and can't be sent again", async () => {
    const sent = await converseWithOneCorrection(() => ({ status: 204 }));
    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.reportCorrection }));

    expect(await screen.findByText(PRACTICE_COPY.reportedCorrection)).toBeTruthy();
    expect(announcePolite).toHaveBeenCalledWith(PRACTICE_COPY.reportedCorrection, { queue: true });
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.reportCorrection })).toBeNull();
    const reports = sent.filter((request) => request.route === "POST /feedback/corrections");
    expect(reports.map((request) => request.body)).toEqual([{ turn_id: TURN_ID, correction_index: 0 }]);
  });

  it("says so when the report didn't go, and tapping again sends it", async () => {
    let attempts = 0;
    await converseWithOneCorrection(() => {
      attempts += 1;
      return attempts === 1 ? { status: 500, data: { detail: "boom" } } : { status: 204 };
    });
    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.reportCorrection }));
    expect(await screen.findByText(PRACTICE_COPY.reportFailed)).toBeTruthy();
    expect(announceAssertive).toHaveBeenCalledWith(PRACTICE_COPY.reportFailed);

    await fireEvent.press(screen.getByRole("button", { name: PRACTICE_COPY.reportCorrection }));
    await waitFor(() => expect(screen.getByText(PRACTICE_COPY.reportedCorrection)).toBeTruthy());
    expect(attempts).toBe(2);
  });
});
