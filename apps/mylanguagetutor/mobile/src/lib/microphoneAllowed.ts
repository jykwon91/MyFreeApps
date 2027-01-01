import { ExpoSpeechRecognitionModule } from "expo-speech-recognition";
import type { RefObject } from "react";
import { PERMISSION_ANSWER_TIMEOUT_MS } from "../constants/voice";
import type { SpeechAttempt } from "../types/SpeechAttempt";

/**
 * Whether the microphone (and, on iOS, speech recognition) is allowed, asking only when it isn't:
 * on Android the request opens the system's permission activity every time, granted or not, and
 * that sends the app to the background. `asking` holds the attempt whose dialog is up; a request that
 * settles after a newer attempt took over leaves that attempt's claim alone. A request nobody answers
 * within PERMISSION_ANSWER_TIMEOUT_MS ends with `answered: false` and releases the claim, so later
 * background events abort the attempt again.
 */
export async function microphoneAllowed(
  attempt: SpeechAttempt,
  asking: RefObject<SpeechAttempt | null>,
): Promise<{ granted: boolean; answered: boolean }> {
  const current = await ExpoSpeechRecognitionModule.getPermissionsAsync();
  if (current.granted) return { granted: true, answered: true };
  asking.current = attempt;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), PERMISSION_ANSWER_TIMEOUT_MS);
  });
  try {
    const answer = await Promise.race([ExpoSpeechRecognitionModule.requestPermissionsAsync(), timedOut]);
    return answer ? { granted: answer.granted, answered: true } : { granted: false, answered: false };
  } finally {
    clearTimeout(timer);
    if (asking.current === attempt) asking.current = null;
  }
}
