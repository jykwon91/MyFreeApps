/**
 * The one place the app decides where speech is turned into text: on the phone, so a voice memo's audio never leaves it.
 * Every call to the phone's recognizer passes this (`dishRecognitionOptions`), and a test fails if one doesn't.
 */
export const REQUIRES_ON_DEVICE_RECOGNITION = true;

/** Used when the phone reports no language of its own. */
export const FALLBACK_SPEECH_LOCALE = "en-US";

export const VOICE_COPY = {
  start: "Speak what you had",
  getReady: "Getting ready…",
  listening: "Listening…",
  stop: "Done",
  cancel: "Cancel",
  finishing: "Finishing…",
  finding: "Finding the dishes…",
  transcriptLabel: "What you said so far",
  transcriptEmpty: "Start talking. Your words show here as you speak.",
  elapsed: (seconds: number, max: number) => `${clock(seconds)} of ${clock(max)}`,
  unsupported: "Voice isn't available on this phone for your language, because it can't turn speech into text on the phone itself. You can type what you had instead.",
  rationaleTitle: "Use the microphone?",
  rationaleBody:
    "To turn your voice into text, MyFoodLog needs the microphone and speech recognition. Your phone does the listening itself: the audio never leaves the phone and is never saved. Only the words are used, and only after you tap Done.",
  rationaleContinue: "Continue",
  rationaleNotNow: "Not now",
  denied: "Microphone or speech recognition is off for MyFoodLog. Turn it on in Settings to use your voice, or type what you had.",
  noSpeech: "Didn't hear anything. Try again, closer to the phone.",
  failed: "Couldn't listen. Try again, or type what you had.",
  offlineKept: "You're offline, so your words went into Notes. Add the dishes by hand, or try again with a signal.",
  extractFailedKept: "Couldn't pick out the dishes, so your words went into Notes. Add the dishes by hand.",
  extractRateLimited: "Too many tries. Wait a few minutes. Your words went into Notes. Add the dishes by hand.",
  extractLimit: "Today's voice lookups are used up, so your words went into Notes. Add the dishes by hand.",
  nothingFound: "No dishes found in that. Your words went into Notes.",
  suggestionsFound: (count: number) => `Found ${count} ${count === 1 ? "dish" : "dishes"}. Check them, then save.`,
} as const;

function clock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
