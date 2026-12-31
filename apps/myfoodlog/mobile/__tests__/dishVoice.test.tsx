import { VOICE_MEMO_MAX_SECONDS } from "@myfoodlog/api-client/constants/voice";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import * as fs from "fs";
import * as path from "path";
import { Alert, type AlertButton } from "react-native";
import { REQUIRES_ON_DEVICE_RECOGNITION } from "../src/constants/voice";
import { useDishVoice } from "../src/hooks/useDishVoice";
import { hearEvent, speechModule } from "./support/speechRecognitionMock";

jest.mock("expo-speech-recognition", () => jest.requireActual("./support/speechRecognitionMock").speechRecognitionMock);

let spoken: jest.Mock;
let rationaleAnswer: "Continue" | "Not now";

/** Starts a memo the way the owner does and has the phone report that it is listening. */
async function listen(onFinal = spoken) {
  const hook = await renderHook(() => useDishVoice(onFinal));
  await act(async () => {
    await hook.result.current.start();
  });
  await hearEvent("start");
  return hook;
}

beforeEach(() => {
  spoken = jest.fn();
  rationaleAnswer = "Continue";
  jest.clearAllMocks();
  speechModule.isRecognitionAvailable.mockReturnValue(true);
  speechModule.supportsOnDeviceRecognition.mockReturnValue(true);
  speechModule.getPermissionsAsync.mockResolvedValue({ granted: true });
  speechModule.requestPermissionsAsync.mockResolvedValue({ granted: true });
  jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => {
    (buttons as AlertButton[]).find((button) => button.text === rationaleAnswer)?.onPress?.();
  });
});

describe("recognition happens on the phone", () => {
  it("always asks the recognizer to stay on the device, from the one constant", async () => {
    await listen();

    expect(REQUIRES_ON_DEVICE_RECOGNITION).toBe(true);
    expect(speechModule.start).toHaveBeenCalledTimes(1);
    for (const [options] of speechModule.start.mock.calls) {
      expect(options.requiresOnDeviceRecognition).toBe(REQUIRES_ON_DEVICE_RECOGNITION);
    }
  });

  it("does so on a second memo too", async () => {
    const first = await listen();
    await act(async () => first.result.current.cancel());
    await hearEvent("end");
    await first.unmount();
    await listen();

    expect(speechModule.start).toHaveBeenCalledTimes(2);
    for (const [options] of speechModule.start.mock.calls) expect(options.requiresOnDeviceRecognition).toBe(true);
  });

  it("has exactly one call site of the recognizer's start in the app, and it builds its options from that constant", () => {
    const root = path.join(__dirname, "..");
    const files: string[] = [];
    const walk = (directory: string): void => {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const full = path.join(directory, entry.name);
        if (entry.isDirectory() && !["node_modules", "__tests__", ".expo", "ios", "android"].includes(entry.name)) walk(full);
        else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
      }
    };
    walk(path.join(root, "src"));
    walk(path.join(root, "app"));
    const read = (file: string): string => fs.readFileSync(file, "utf8");

    const callers = files.filter((file) => /ExpoSpeechRecognitionModule\s*\.\s*start\s*\(/.test(read(file)));
    expect(callers.map((file) => path.relative(root, file))).toEqual(["src/hooks/useDishVoice.ts"]);
    expect(read(callers[0])).toMatch(/ExpoSpeechRecognitionModule\.start\(dishRecognitionOptions\(/);

    const choosers = files.filter((file) => /requiresOnDeviceRecognition/.test(read(file)));
    expect(choosers.map((file) => path.relative(root, file))).toEqual(["src/utils/dishRecognitionOptions.ts"]);
    expect(read(choosers[0])).toMatch(/requiresOnDeviceRecognition: REQUIRES_ON_DEVICE_RECOGNITION/);
  });

  it("offers no voice at all when the phone can't recognize speech on the device", async () => {
    speechModule.supportsOnDeviceRecognition.mockReturnValue(false);
    const hook = await renderHook(() => useDishVoice(spoken));

    await act(async () => {
      await hook.result.current.start();
    });

    expect(hook.result.current.isSupported).toBe(false);
    expect(hook.result.current.failure).toBe("unsupported");
    expect(speechModule.start).not.toHaveBeenCalled();
  });
});

describe("a voice memo", () => {
  it("shows the words as they are heard and hands them on once, when the owner taps Done", async () => {
    const hook = await listen();

    await hearEvent("result", { isFinal: false, results: [{ transcript: "the noodles were" }] });
    expect(hook.result.current.heard).toBe("the noodles were");
    await hearEvent("result", { isFinal: false, results: [{ transcript: "the noodles were great" }] });
    expect(hook.result.current.heard).toBe("the noodles were great");

    await act(async () => hook.result.current.stop());
    expect(speechModule.stop).toHaveBeenCalledTimes(1);
    expect(hook.result.current.phase).toBe("finishing");
    await hearEvent("result", { isFinal: true, results: [{ transcript: "the noodles were great" }] });
    await hearEvent("end");

    expect(spoken).toHaveBeenCalledTimes(1);
    expect(spoken).toHaveBeenCalledWith("the noodles were great");
    expect(hook.result.current.phase).toBe("idle");
    expect(hook.result.current.heard).toBe("");
  });

  it("joins the segments a recognizer finishes one at a time", async () => {
    const hook = await listen();

    await hearEvent("result", { isFinal: true, results: [{ transcript: "The soup was fine." }] });
    await hearEvent("result", { isFinal: false, results: [{ transcript: "the dumplings" }] });
    expect(hook.result.current.heard).toBe("The soup was fine. the dumplings");
    await act(async () => hook.result.current.stop());
    await hearEvent("result", { isFinal: true, results: [{ transcript: "the dumplings were great" }] });
    await hearEvent("end");

    expect(spoken).toHaveBeenCalledWith("The soup was fine. the dumplings were great");
  });

  it("drops the words when the owner cancels", async () => {
    const hook = await listen();
    await hearEvent("result", { isFinal: false, results: [{ transcript: "something private" }] });

    await act(async () => hook.result.current.cancel());
    expect(speechModule.abort).toHaveBeenCalledTimes(1);
    await hearEvent("end");

    expect(spoken).not.toHaveBeenCalled();
    expect(hook.result.current.heard).toBe("");
    expect(hook.result.current.phase).toBe("idle");
  });

  it("aborts a memo cancelled before the phone said it had started, the moment it does", async () => {
    const hook = await renderHook(() => useDishVoice(spoken));
    await act(async () => {
      await hook.result.current.start();
    });

    await act(async () => hook.result.current.cancel());
    expect(speechModule.abort).not.toHaveBeenCalled();
    await hearEvent("start");

    expect(speechModule.abort).toHaveBeenCalledTimes(1);
    await hearEvent("end");
    expect(spoken).not.toHaveBeenCalled();
  });

  it("stops by itself when the minute is up", async () => {
    jest.useFakeTimers();
    try {
      const hook = await listen();

      await act(async () => {
        jest.advanceTimersByTime((VOICE_MEMO_MAX_SECONDS - 1) * 1000);
      });
      expect(speechModule.stop).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });

      expect(speechModule.stop).toHaveBeenCalledTimes(1);
      expect(hook.result.current.seconds).toBe(VOICE_MEMO_MAX_SECONDS);
    } finally {
      jest.useRealTimers();
    }
  });

  it("aborts the phone's recognizer when the screen closes mid-memo", async () => {
    const hook = await listen();

    await hook.unmount();

    expect(speechModule.abort).toHaveBeenCalledTimes(1);
  });

  it("says nothing was heard, and hands nothing on, when there was silence", async () => {
    const hook = await listen();

    await hearEvent("error", { error: "no-speech" });
    await hearEvent("end");

    expect(hook.result.current.failure).toBe("no-speech");
    expect(spoken).not.toHaveBeenCalled();
  });

  it("keeps the words said when the phone times out on silence after them", async () => {
    await listen();
    await hearEvent("result", { isFinal: false, results: [{ transcript: "great dumplings" }] });

    await hearEvent("error", { error: "no-speech" });
    await hearEvent("end");

    expect(spoken).toHaveBeenCalledWith("great dumplings");
  });
});

describe("the microphone and speech permission", () => {
  beforeEach(() => speechModule.getPermissionsAsync.mockResolvedValue({ granted: false }));

  it("explains first, then asks, then listens", async () => {
    const hook = await renderHook(() => useDishVoice(spoken));

    await act(async () => {
      await hook.result.current.start();
    });

    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(jest.mocked(Alert.alert).mock.invocationCallOrder[0]).toBeLessThan(speechModule.requestPermissionsAsync.mock.invocationCallOrder[0]);
    expect(speechModule.start).toHaveBeenCalledTimes(1);
  });

  it("asks for nothing and doesn't listen when the owner says Not now", async () => {
    rationaleAnswer = "Not now";
    const hook = await renderHook(() => useDishVoice(spoken));

    await act(async () => {
      await hook.result.current.start();
    });

    expect(speechModule.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(speechModule.start).not.toHaveBeenCalled();
    expect(hook.result.current.phase).toBe("idle");
  });

  it("says so, and doesn't listen, when the phone refuses", async () => {
    speechModule.requestPermissionsAsync.mockResolvedValue({ granted: false });
    const hook = await renderHook(() => useDishVoice(spoken));

    await act(async () => {
      await hook.result.current.start();
    });

    await waitFor(() => expect(hook.result.current.failure).toBe("denied"));
    expect(speechModule.start).not.toHaveBeenCalled();
  });
});
