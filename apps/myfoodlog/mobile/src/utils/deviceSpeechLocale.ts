import { FALLBACK_SPEECH_LOCALE } from "../constants/voice";

/** The language the phone is set to, as a recognizer's language tag. */
export function deviceSpeechLocale(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale || FALLBACK_SPEECH_LOCALE;
  } catch {
    return FALLBACK_SPEECH_LOCALE;
  }
}
