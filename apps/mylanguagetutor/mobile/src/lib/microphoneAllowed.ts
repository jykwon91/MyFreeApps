import { ExpoSpeechRecognitionModule } from "expo-speech-recognition";
import type { RefObject } from "react";
import type { SpeechAttempt } from "../types/SpeechAttempt";

/**
 * Whether the microphone (and, on iOS, speech recognition) is allowed, asking only when it isn't:
 * on Android the request opens the system's permission activity every time, granted or not, and
 * that sends the app to the background. `asking` holds the attempt whose dialog is up; a request that
 * settles after a newer attempt took over leaves that attempt's claim alone.
 */
export async function microphoneAllowed(attempt: SpeechAttempt, asking: RefObject<SpeechAttempt | null>): Promise<{ granted: boolean }> {
  const current = await ExpoSpeechRecognitionModule.getPermissionsAsync();
  if (current.granted) return current;
  asking.current = attempt;
  try {
    return await ExpoSpeechRecognitionModule.requestPermissionsAsync();
  } finally {
    if (asking.current === attempt) asking.current = null;
  }
}
