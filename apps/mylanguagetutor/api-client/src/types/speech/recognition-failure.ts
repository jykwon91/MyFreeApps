/**
 * Why a listening attempt ended without a usable transcript.
 * - ``denied``: the microphone (or speech recognition) permission was refused, or blocked by policy
 * - ``unanswered``: the phone asked for the microphone and nobody answered in time (the dialog was dismissed or
 *   never settled); nothing was refused, so asking again is fine
 * - ``no_speech``: nothing was heard
 * - ``interrupted``: the microphone was taken mid-utterance (a call, another app) or stopped recording
 * - ``unavailable``: the browser's or phone's speech service failed (network / device)
 */
export type RecognitionFailure = "denied" | "unanswered" | "no_speech" | "interrupted" | "unavailable";
