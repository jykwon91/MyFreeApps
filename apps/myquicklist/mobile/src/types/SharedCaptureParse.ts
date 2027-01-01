import type { SharedCapture } from "./SharedCapture";

/** What reading a drop box file came to. An error carries a code only, never any of the file's words. */
export type SharedCaptureParse =
  | { kind: "ok"; capture: SharedCapture }
  /** A version this app doesn't know yet: the file stays for a newer app. */
  | { kind: "unknown_version" }
  /** The file can never be imported. */
  | { kind: "invalid"; code: string };
