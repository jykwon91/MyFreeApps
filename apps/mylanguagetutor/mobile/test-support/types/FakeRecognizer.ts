import type { ExpoSpeechRecognitionErrorCode } from "expo-speech-recognition";

/** The phone's speech recognizer, as a test sets it up. */
export interface FakeRecognizer {
  /** The phone has a speech recognition service at all. */
  available: boolean;
  /** Android's on-device recognizer exists (Android 12 and later, with Google's speech services). */
  onDevice: boolean;
  /** The languages the on-device recognizer has installed, as the phone writes them. */
  installedLocales: string[];
  /**
   * Where the permission stands: not asked yet (the prompt grants it), granted, or refused (once, so
   * the prompt can come again, or for good: Android's USER_FIXED, which only Settings can undo).
   */
  permission: "undetermined" | "granted" | "denied" | "blocked";
  /**
   * What the phone does while its permission dialog is up: Android's is an activity of its own, so the
   * app goes to the background and comes back. Null for iOS, whose prompt only makes the app inactive.
   */
  duringPermissionDialog: (() => Promise<void>) | null;
  /**
   * The phone takes a while to start recording, until `beginRecording`, as iOS can: a stop or abort
   * sent meanwhile ends at once, overtaking the start, and recording still begins afterwards.
   */
  startsLate: boolean;
  /** The phone carries out an abort only at `finishAborting`, as iOS's own task can lag. */
  abortsLate: boolean;
  /**
   * The phone answers a stop with this error, then the end, instead of a final result, as some Android
   * phones do with `client`. `no-speech` comes as Android's no-match: a nomatch event first.
   */
  stopFailsWith: ExpoSpeechRecognitionErrorCode | null;
}
