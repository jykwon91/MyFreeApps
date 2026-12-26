import { VOICE_COPY } from "@mylanguagetutor/api-client/constants/voiceCopy";
import { VOICE_PRIVACY_ACK_STORAGE_ITEM } from "@mylanguagetutor/api-client/constants/voicePrivacyAck";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { act, fireEvent, renderHook, screen, waitFor } from "@testing-library/react-native";
import { ExpoSpeechRecognitionModule } from "expo-speech-recognition";
import { router } from "expo-router";
import { AppState, Linking } from "react-native";
import type { AppStateStatus } from "react-native";
import { useSpeechInput } from "../src/hooks/useSpeechInput";
import { PERMISSION_ANSWER_TIMEOUT_MS, PHONE_VOICE_COPY } from "../src/constants/voice";
import { setAppState } from "../test-support/appForeground";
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

  it("keeps a newer attempt's dialog protected when an older request settles after it began", async () => {
    const dialogs: Array<() => void> = [];
    installRecognizer({
      permission: "undetermined",
      duringPermissionDialog: () => new Promise<void>((resolve) => dialogs.push(resolve)),
    });
    await openCafeConversation();
    await fireEvent.press(micButton(VOICE_COPY.micLabels.idle));
    await waitFor(() => expect(dialogs).toHaveLength(1));
    // The learner taps stop, then speak again, while the first dialog is still up.
    await fireEvent.press(micButton(VOICE_COPY.micLabels.listening));
    await fireEvent.press(micButton(VOICE_COPY.micLabels.idle));
    await waitFor(() => expect(dialogs).toHaveLength(2));

    await act(async () => dialogs[0]());
    appMovesTo("background");
    await act(async () => dialogs[1]());
    appMovesTo("active");

    await waitFor(() => expect(isListening()).toBe(true));
    expect(started).toHaveLength(1);
  });

  it("waits for the learner to come back when the answer arrives while the app is away", async () => {
    installRecognizer({
      permission: "undetermined",
      duringPermissionDialog: async () => {
        appMovesTo("background");
        setAppState("background");
      },
    });
    await openCafeConversation();
    await fireEvent.press(micButton(VOICE_COPY.micLabels.idle));
    await act(async () => {});

    expect(permissionRequests).toHaveLength(1);
    expect(started).toHaveLength(0);

    setAppState("active");
    appMovesTo("active");
    await waitFor(() => expect(isListening()).toBe(true));
    expect(started).toHaveLength(1);
  });

  describe("a permission request that is never answered", () => {
    async function neverAnswered(): Promise<void> {
      installRecognizer({ permission: "undetermined", duringPermissionDialog: () => new Promise<void>(() => {}) });
      await openCafeConversation();
      await fireEvent.press(micButton(VOICE_COPY.micLabels.idle));
      await act(async () => {});
      expect(permissionRequests).toHaveLength(1);
    }

    it("gives up after the wait and says it wasn't answered, not that the microphone is blocked", async () => {
      await neverAnswered();

      await act(async () => jest.advanceTimersByTime(PERMISSION_ANSWER_TIMEOUT_MS));

      expect(await screen.findByText(VOICE_COPY.permissionUnanswered)).toBeTruthy();
      expect(screen.queryByRole("header", { name: VOICE_COPY.micBlocked })).toBeNull();
      expect(micButton(VOICE_COPY.micLabels.idle)).toBeTruthy();
      expect(started).toHaveLength(0);
    });

    it("lets later background events end the next attempt, as the claim is released", async () => {
      await neverAnswered();
      await act(async () => jest.advanceTimersByTime(PERMISSION_ANSWER_TIMEOUT_MS));
      installRecognizer({ permission: "granted" });
      await fireEvent.press(micButton(VOICE_COPY.micLabels.idle));
      await waitFor(() => expect(isListening()).toBe(true));

      await moveApp("background");
      await waitFor(() => expect(isListening()).toBe(false));
    });

    it("keeps waiting until the wait is up", async () => {
      await neverAnswered();

      await act(async () => jest.advanceTimersByTime(PERMISSION_ANSWER_TIMEOUT_MS - 1));

      expect(screen.queryByText(VOICE_COPY.permissionUnanswered)).toBeNull();
    });
  });

  it("says the microphone is unavailable when the phone can't tell whether it is allowed", async () => {
    installRecognizer({ permission: "granted" });
    jest.spyOn(ExpoSpeechRecognitionModule, "getPermissionsAsync").mockRejectedValueOnce(new Error("no module"));
    jest.spyOn(console, "warn").mockImplementationOnce(() => {});
    await openCafeConversation();
    await fireEvent.press(micButton(VOICE_COPY.micLabels.idle));

    expect(await screen.findByText(VOICE_COPY.unavailable)).toBeTruthy();
    expect(started).toHaveLength(0);
  });

  describe("an answer that arrives while the app is away", () => {
    function awayDuringDialog(permission: "undetermined" | "denied"): void {
      installRecognizer({
        permission,
        duringPermissionDialog: async () => {
          appMovesTo("background");
          setAppState("background");
        },
      });
    }

    async function comeBack(): Promise<void> {
      setAppState("active");
      await act(async () => appMovesTo("active"));
    }

    it("shows the blocked notice at once when it was a refusal, without waiting for the learner", async () => {
      awayDuringDialog("denied");
      await openCafeConversation();
      await fireEvent.press(micButton(VOICE_COPY.micLabels.idle));

      expect(await screen.findByRole("header", { name: VOICE_COPY.micBlocked })).toBeTruthy();
      expect(started).toHaveLength(0);
    });

    it("never starts when the learner stops while it waits", async () => {
      awayDuringDialog("undetermined");
      await openCafeConversation();
      await fireEvent.press(micButton(VOICE_COPY.micLabels.idle));
      await act(async () => {});
      await fireEvent.press(micButton(VOICE_COPY.micLabels.listening));

      // Its listener is gone at once, not left until the learner next returns.
      const waiter = jest.mocked(AppState.addEventListener).mock.results.at(-1)?.value as { remove: jest.Mock };
      expect(waiter.remove).toHaveBeenCalledTimes(1);
      await comeBack();
      expect(started).toHaveLength(0);
      expect(micButton(VOICE_COPY.micLabels.idle)).toBeTruthy();
    });

    it("never starts when the learner switches to typing while it waits", async () => {
      awayDuringDialog("undetermined");
      await openCafeConversation();
      await fireEvent.press(micButton(VOICE_COPY.micLabels.idle));
      await act(async () => {});
      await fireEvent.press(screen.getByRole("button", { name: VOICE_COPY.typeInstead }));

      await comeBack();
      expect(started).toHaveLength(0);
    });

    it("never starts when the screen closes while it waits", async () => {
      awayDuringDialog("undetermined");
      await openCafeConversation();
      await fireEvent.press(micButton(VOICE_COPY.micLabels.idle));
      await act(async () => {});
      await act(async () => router.back());

      await comeBack();
      expect(started).toHaveLength(0);
    });

    it("ignores a second start while it waits, and starts once", async () => {
      awayDuringDialog("undetermined");
      const { result } = await renderHook(() => useSpeechInput("es-MX", true, () => {}));
      await act(async () => result.current.start());
      await act(async () => result.current.start());

      await comeBack();
      expect(permissionRequests).toHaveLength(1);
      await waitFor(() => expect(started).toHaveLength(1));
    });
  });
});
