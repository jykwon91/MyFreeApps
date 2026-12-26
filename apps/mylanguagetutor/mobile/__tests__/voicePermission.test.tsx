import { VOICE_COPY } from "@mylanguagetutor/api-client/constants/voiceCopy";
import { VOICE_PRIVACY_ACK_STORAGE_ITEM } from "@mylanguagetutor/api-client/constants/voicePrivacyAck";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AppState, Linking } from "react-native";
import type { AppStateStatus } from "react-native";
import { PHONE_VOICE_COPY } from "../src/constants/voice";
import { moveApp } from "../test-support/conversation";
import { goQuiet, installRecognizer, isListening, permissionRequests, started } from "../test-support/fakeSpeechRecognition";
import { micButton, openCafeConversation, phone, resetVoiceConversation, tapToSpeak } from "../test-support/voiceConversation";

// Android's permission dialog is an activity of its own: opening it sends the app to the background
// and closing it brings the app back, and the request opens it even when the microphone is allowed.
jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "Pixel" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo/fetch", () => jest.requireActual("../test-support/fakeExpoFetch"));
jest.mock("expo-speech", () => jest.requireActual("../test-support/fakeSpeech"));
jest.mock("expo-keep-awake", () => ({ useKeepAwake: () => {} }));

const openSettings = jest.spyOn(Linking, "openSettings");

beforeEach(() => {
  resetVoiceConversation();
  storedItems.set(VOICE_PRIVACY_ACK_STORAGE_ITEM, "may_send");
  openSettings.mockReset().mockResolvedValue(undefined);
});

/** The phone tells the app's listeners it moved, from inside the permission request, which the screen's own act already covers. */
function appMovesTo(state: AppStateStatus): void {
  jest
    .mocked(AppState.addEventListener)
    .mock.calls.forEach(([type, listener]) => (type === "change" ? (listener as (next: AppStateStatus) => void)(state) : undefined));
}

async function dialogSendsAppAway(): Promise<void> {
  appMovesTo("background");
  appMovesTo("active");
}

describe("the microphone permission on Android", () => {
  it("starts listening without asking when the microphone is already allowed", async () => {
    installRecognizer({ permission: "granted", duringPermissionDialog: dialogSendsAppAway });
    const { sent } = await openCafeConversation();
    await tapToSpeak();

    expect(permissionRequests).toHaveLength(0);
    expect(started).toHaveLength(1);
    await phone(() => goQuiet("Hola"));
    expect(sent.map((request) => request.text)).toEqual(["Hola"]);
  });

  it("keeps the attempt when its own permission dialog sends the app to the background, then listens", async () => {
    installRecognizer({ permission: "undetermined", duringPermissionDialog: dialogSendsAppAway });
    await openCafeConversation();
    await tapToSpeak();

    expect(permissionRequests).toHaveLength(1);
    expect(started).toHaveLength(1);
    expect(micButton(VOICE_COPY.micLabels.listening)).toBeTruthy();
    await phone(() => goQuiet("Hola"));
  });

  it("still drops the answer when the app goes to the background while listening", async () => {
    installRecognizer({ permission: "undetermined", duringPermissionDialog: dialogSendsAppAway });
    const { sent } = await openCafeConversation();
    await tapToSpeak();

    await moveApp("background");
    await waitFor(() => expect(isListening()).toBe(false));
    await moveApp("active");
    expect(sent).toHaveLength(0);
  });

  it("shows how to allow the microphone when the learner refuses the dialog", async () => {
    installRecognizer({ permission: "denied", duringPermissionDialog: dialogSendsAppAway });
    await openCafeConversation();
    await fireEvent.press(micButton(VOICE_COPY.micLabels.idle));

    expect(await screen.findByRole("header", { name: VOICE_COPY.micBlocked })).toBeTruthy();
    expect(started).toHaveLength(0);
    expect(permissionRequests).toHaveLength(1);
  });

  it("shows the notice, with a way to Settings, once the refusal is for good", async () => {
    installRecognizer({ permission: "blocked", duringPermissionDialog: dialogSendsAppAway });
    await openCafeConversation();
    await fireEvent.press(micButton(VOICE_COPY.micLabels.idle));

    expect(await screen.findByRole("header", { name: VOICE_COPY.micBlocked })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: PHONE_VOICE_COPY.openSettings }));
    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(started).toHaveLength(0);
  });
});
