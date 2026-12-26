import { ExpoSpeechRecognitionModule } from "expo-speech-recognition";
import type { RefObject } from "react";

/**
 * Whether the microphone (and, on iOS, speech recognition) is allowed, asking only when it isn't:
 * on Android the request opens the system's permission activity every time, granted or not, and
 * that sends the app to the background. `asking` is true while that dialog is up.
 */
export async function microphoneAllowed(asking: RefObject<boolean>): Promise<{ granted: boolean }> {
  const current = await ExpoSpeechRecognitionModule.getPermissionsAsync();
  if (current.granted) return current;
  asking.current = true;
  try {
    return await ExpoSpeechRecognitionModule.requestPermissionsAsync();
  } finally {
    asking.current = false;
  }
}
