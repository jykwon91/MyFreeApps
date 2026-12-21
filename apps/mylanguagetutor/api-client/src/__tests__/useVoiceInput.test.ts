// @vitest-environment jsdom
// renderHook needs a DOM; the package's own code still runs DOM-free in every other test.
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useVoiceInput } from "../hooks/useVoiceInput";
import type { RequestPhase } from "../types/session/request-phase";
import type { VoiceInputConfig } from "../types/session/voice-input-config";
import type { SpeechRecognitionControls } from "../types/speech/speech-recognition-controls";

function recognition(overrides: Partial<SpeechRecognitionControls> = {}): SpeechRecognitionControls {
  return { supported: true, listening: false, interim: "", failure: null, start: vi.fn(), stop: vi.fn(), abort: vi.fn(), clearFailure: vi.fn(), ...overrides };
}

function config(overrides: Partial<VoiceInputConfig> = {}): VoiceInputConfig {
  return {
    recognition: recognition(),
    speaking: false,
    stopSpeaking: vi.fn(),
    requestPhase: "idle",
    block: null,
    canStart: true,
    privacyAcked: true,
    ackPrivacy: vi.fn(),
    focusTypedAnswer: vi.fn(),
    ...overrides,
  };
}

describe("useVoiceInput", () => {
  it("speaks where recognition is supported, and types where it isn't", () => {
    expect(renderHook(() => useVoiceInput(config())).result.current).toMatchObject({ mode: "voice", view: "voice", phase: "idle" });
    const typed = renderHook(() => useVoiceInput(config({ recognition: recognition({ supported: false }) })));
    expect(typed.result.current).toMatchObject({ mode: "text", view: "text" });
  });

  it("stops the tutor's voice before listening, so tapping while it speaks interrupts it", () => {
    const order: string[] = [];
    const settings = config({
      speaking: true,
      stopSpeaking: () => order.push("stop speaking"),
      recognition: recognition({ start: () => order.push("listen") }),
    });
    const { result } = renderHook(() => useVoiceInput(settings));
    expect(result.current.phase).toBe("speaking");
    act(() => result.current.startListening());
    expect(order).toEqual(["stop speaking", "listen"]);
  });

  it("doesn't listen while a turn is in flight or the session is blocked", () => {
    const busy = config({ requestPhase: "waiting" });
    const blocked = config({ block: "daily_limit" });
    for (const settings of [busy, blocked]) {
      const { result } = renderHook(() => useVoiceInput(settings));
      act(() => result.current.startListening());
    }
    expect(busy.recognition.start).not.toHaveBeenCalled();
    expect(busy.stopSpeaking).not.toHaveBeenCalled();
    expect(blocked.recognition.start).not.toHaveBeenCalled();
  });

  it("keeps that the notice was read, then listens", () => {
    const settings = config({ privacyAcked: false });
    const { result } = renderHook(() => useVoiceInput(settings));
    expect(result.current.view).toBe("privacy");
    act(() => result.current.acceptPrivacy());
    expect(settings.ackPrivacy).toHaveBeenCalledTimes(1);
    expect(settings.recognition.start).toHaveBeenCalledTimes(1);
  });

  it("does nothing on continuing the notice, nor on tapping, until the conversation can start", () => {
    const notice = config({ privacyAcked: false, canStart: false });
    const { result } = renderHook(() => useVoiceInput(notice));
    act(() => result.current.acceptPrivacy());
    act(() => result.current.startListening());
    act(() => result.current.tryRetry());
    expect(notice.ackPrivacy).not.toHaveBeenCalled();
    expect(notice.recognition.start).not.toHaveBeenCalled();
    expect(notice.stopSpeaking).not.toHaveBeenCalled();
  });

  it("listens on continuing the notice once the conversation can start", () => {
    const settings = config({ privacyAcked: false, canStart: false });
    const { result, rerender } = renderHook(({ canStart }) => useVoiceInput({ ...settings, canStart }), {
      initialProps: { canStart: false },
    });
    rerender({ canStart: true });
    act(() => result.current.acceptPrivacy());
    expect(settings.ackPrivacy).toHaveBeenCalledTimes(1);
    expect(settings.recognition.start).toHaveBeenCalledTimes(1);
  });

  it("drops what was being said and clears the last failure on switching to typing, and switches back", () => {
    const settings = config({ recognition: recognition({ failure: "denied" }) });
    const { result } = renderHook(() => useVoiceInput(settings));
    expect(result.current.view).toBe("denied");
    act(() => result.current.switchToText());
    expect(settings.recognition.abort).toHaveBeenCalledTimes(1);
    expect(settings.recognition.stop).not.toHaveBeenCalled();
    expect(settings.recognition.clearFailure).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ mode: "text", view: "text" });
    act(() => result.current.switchToVoice());
    expect(result.current.mode).toBe("voice");
  });

  it("is listening while the microphone is open, over the tutor's voice", () => {
    const settings = config({ speaking: true, recognition: recognition({ listening: true }) });
    expect(renderHook(() => useVoiceInput(settings)).result.current.phase).toBe("listening");
  });

  it("allows replaying a reply until the microphone opens, and again once it closes", () => {
    const { result, rerender } = renderHook(({ listening }) => useVoiceInput(config({ recognition: recognition({ listening }) })), {
      initialProps: { listening: false },
    });
    expect(result.current.canReplay).toBe(true);
    rerender({ listening: true });
    expect(result.current.canReplay).toBe(false);
    rerender({ listening: false });
    expect(result.current.canReplay).toBe(true);
  });

  it("doesn't allow replaying while a reply is on its way, and allows it again once the turn is done", () => {
    const { result, rerender } = renderHook(({ requestPhase }) => useVoiceInput(config({ requestPhase })), {
      initialProps: { requestPhase: "waiting" as RequestPhase },
    });
    expect(result.current.canReplay).toBe(false);
    rerender({ requestPhase: "replying" });
    expect(result.current.canReplay).toBe(false);
    rerender({ requestPhase: "idle" });
    expect(result.current.canReplay).toBe(true);
  });

  it("allows replaying while the tutor speaks, since tapping the microphone stops it first", () => {
    const { result } = renderHook(() => useVoiceInput(config({ speaking: true })));
    expect(result.current.canReplay).toBe(true);
  });

  it("takes up a retry prompt by listening when the learner speaks, stopping the tutor's voice first", () => {
    const order: string[] = [];
    const settings = config({
      stopSpeaking: () => order.push("stop speaking"),
      recognition: recognition({ start: () => order.push("listen") }),
    });
    const { result } = renderHook(() => useVoiceInput(settings));
    act(() => result.current.tryRetry());
    expect(order).toEqual(["stop speaking", "listen"]);
    expect(settings.focusTypedAnswer).not.toHaveBeenCalled();
  });

  it("takes up a retry prompt in the typed answer when the learner types", () => {
    const settings = config();
    const { result } = renderHook(() => useVoiceInput(settings));
    act(() => result.current.switchToText());
    act(() => result.current.tryRetry());
    expect(settings.focusTypedAnswer).toHaveBeenCalledTimes(1);
    expect(settings.recognition.start).not.toHaveBeenCalled();
  });
});
