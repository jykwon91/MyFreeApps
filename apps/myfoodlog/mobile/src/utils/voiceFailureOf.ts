import { VOICE_COPY } from "../constants/voice";
import type { VoiceFailure } from "../types/VoiceFailure";

/** What a recognizer error code means for the owner. */
export function voiceFailureOf(code: string): VoiceFailure {
  if (code === "not-allowed") return "denied";
  if (code === "no-speech" || code === "speech-timeout") return "no-speech";
  if (code === "language-not-supported" || code === "service-not-allowed") return "unsupported";
  return "failed";
}

export function voiceFailureMessage(failure: VoiceFailure): string {
  if (failure === "denied") return VOICE_COPY.denied;
  if (failure === "no-speech") return VOICE_COPY.noSpeech;
  if (failure === "unsupported") return VOICE_COPY.unsupported;
  return VOICE_COPY.failed;
}
