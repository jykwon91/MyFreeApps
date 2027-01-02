import type { ExpoSpeechRecognitionOptions } from "expo-speech-recognition";
import { REQUIRES_ON_DEVICE_RECOGNITION } from "../constants/voice";

/**
 * A voice memo about a meal: a few sentences with pauses between them, so it keeps listening (the screen's own timer ends
 * it) and shows the words as they are heard. Recognition happens on the phone: the audio is neither sent nor kept.
 */
export function dishRecognitionOptions(locale: string): ExpoSpeechRecognitionOptions {
  return {
    lang: locale,
    interimResults: true,
    continuous: true,
    maxAlternatives: 1,
    requiresOnDeviceRecognition: REQUIRES_ON_DEVICE_RECOGNITION,
  };
}
