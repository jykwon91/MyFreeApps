import { TRANSCRIPT_MAX_LENGTH } from "@myfoodlog/api-client/constants/extractionLimits";
import { VOICE_MEMO_MAX_SECONDS } from "@myfoodlog/api-client/constants/voice";
import { errorName } from "@platform/mobile";
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from "expo-speech-recognition";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import type { VoiceFailure } from "../types/VoiceFailure";
import type { VoicePhase } from "../types/VoicePhase";
import { confirmVoiceUse } from "../utils/confirmVoiceUse";
import { deviceSpeechLocale } from "../utils/deviceSpeechLocale";
import { dishRecognitionOptions } from "../utils/dishRecognitionOptions";
import { joinHeard } from "../utils/joinHeard";
import { voiceFailureOf } from "../utils/voiceFailureOf";

const TICK_MS = 1_000;

function phaseIs(ref: RefObject<VoicePhase>, phase: VoicePhase): boolean {
  return ref.current === phase;
}

/**
 * One voice memo: the phone turns speech into text on the phone itself (see `dishRecognitionOptions`), the words show as
 * they are heard, and `onFinal` gets them once the owner taps Done, the time runs out or the phone stops. Cancelling,
 * or leaving the screen, drops them. The audio is never kept and the words are never logged: this hook holds them in
 * memory for the screen and hands them to `onFinal`, nothing else.
 */
export function useDishVoice(onFinal: (transcript: string) => void) {
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [heard, setHeard] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [failure, setFailure] = useState<VoiceFailure | null>(null);
  const [isSupported] = useState(() => ExpoSpeechRecognitionModule.isRecognitionAvailable() && ExpoSpeechRecognitionModule.supportsOnDeviceRecognition());

  const phaseRef = useRef<VoicePhase>("idle");
  const committed = useRef("");
  const interim = useRef("");
  /** Cancelled before the phone said it had started: it is aborted the moment it does. */
  const abortWhenStarted = useRef(false);
  const isDiscarded = useRef(false);
  const onFinalRef = useRef(onFinal);
  useEffect(() => {
    onFinalRef.current = onFinal;
  }, [onFinal]);

  const move = useCallback((next: VoicePhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const reset = useCallback(() => {
    committed.current = "";
    interim.current = "";
    abortWhenStarted.current = false;
    setHeard("");
    setSeconds(0);
  }, []);

  const stop = useCallback(() => {
    if (phaseRef.current !== "listening") return;
    move("finishing");
    ExpoSpeechRecognitionModule.stop();
  }, [move]);

  const cancel = useCallback(() => {
    const current = phaseRef.current;
    if (current === "idle") return;
    isDiscarded.current = true;
    if (current === "asking") {
      reset();
      move("idle");
    } else if (current === "starting") {
      abortWhenStarted.current = true;
    } else {
      // The phone's end event frees the screen, so a new memo can't start under the old one's last events.
      move("finishing");
      ExpoSpeechRecognitionModule.abort();
    }
  }, [move, reset]);

  useSpeechRecognitionEvent("start", () => {
    if (phaseRef.current !== "starting") return;
    if (abortWhenStarted.current) {
      ExpoSpeechRecognitionModule.abort();
      return;
    }
    move("listening");
  });

  useSpeechRecognitionEvent("result", (event) => {
    if (phaseRef.current !== "listening" && phaseRef.current !== "finishing") return;
    const text = event.results[0]?.transcript ?? "";
    if (event.isFinal) {
      committed.current = joinHeard(committed.current, text);
      interim.current = "";
    } else {
      interim.current = text;
    }
    setHeard(joinHeard(committed.current, interim.current));
  });

  useSpeechRecognitionEvent("error", ({ error }) => {
    if (phaseRef.current === "idle") return;
    // An abort is the owner's own cancel, not a failure.
    if (error === "aborted") return;
    const kind = voiceFailureOf(error);
    // A silence timeout after words were heard still keeps the words, as a normal end.
    if (kind === "no-speech" && joinHeard(committed.current, interim.current) !== "") return;
    isDiscarded.current = true;
    setFailure(kind);
    // The phone failed to start: nothing is recording and no end event is coming.
    if (phaseRef.current === "starting") {
      reset();
      move("idle");
    }
  });

  useSpeechRecognitionEvent("end", () => {
    if (phaseRef.current === "idle") return;
    if (Platform.OS === "ios") {
      try {
        ExpoSpeechRecognitionModule.setAudioSessionActiveIOS(false, { notifyOthersOnDeactivation: true });
      } catch (error) {
        console.warn("Couldn't release the audio session after listening", errorName(error));
      }
    }
    const words = joinHeard(committed.current, interim.current).slice(0, TRANSCRIPT_MAX_LENGTH);
    const wasDiscarded = isDiscarded.current;
    isDiscarded.current = false;
    reset();
    move("idle");
    if (!wasDiscarded && words !== "") onFinalRef.current(words);
  });

  // The memo's own time limit and its clock.
  useEffect(() => {
    if (phase !== "listening") return;
    const timer = setInterval(() => setSeconds((current) => current + 1), TICK_MS);
    return () => clearInterval(timer);
  }, [phase]);
  useEffect(() => {
    if (phase === "listening" && (seconds >= VOICE_MEMO_MAX_SECONDS || heard.length >= TRANSCRIPT_MAX_LENGTH)) stop();
  }, [phase, seconds, heard, stop]);

  const start = useCallback(async () => {
    if (phaseRef.current !== "idle") return;
    if (!isSupported) {
      setFailure("unsupported");
      return;
    }
    setFailure(null);
    reset();
    isDiscarded.current = false;
    move("asking");
    try {
      const current = await ExpoSpeechRecognitionModule.getPermissionsAsync();
      if (!current.granted) {
        if (!(await confirmVoiceUse())) {
          move("idle");
          return;
        }
        const asked = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
        if (!asked.granted) {
          setFailure("denied");
          move("idle");
          return;
        }
      }
      // Cancelled while the phone was asking.
      if (!phaseIs(phaseRef, "asking")) return;
      move("starting");
      ExpoSpeechRecognitionModule.start(dishRecognitionOptions(deviceSpeechLocale()));
    } catch (error) {
      console.warn("The phone couldn't start listening", errorName(error));
      setFailure("failed");
      move("idle");
    }
  }, [isSupported, move, reset]);

  useEffect(
    () => () => {
      const current = phaseRef.current;
      if (current === "starting" || current === "listening" || current === "finishing") ExpoSpeechRecognitionModule.abort();
    },
    [],
  );

  return { phase, heard, seconds, failure, isSupported, start, stop, cancel };
}
