/** Decides which errors a reporter sends: none past its cap, and not the same one twice in a row. */
export interface ClientErrorGate {
  /** True once the cap is reached: nothing more is sent, so there's no report worth building. */
  full: () => boolean;
  /** True when `key` was seen within the repeat window. Records it either way. */
  isRepeat: (key: string, now: number) => boolean;
  /** Counts one report against the cap. False, and nothing counted, when the cap is reached. */
  take: () => boolean;
  /** Forgets everything. */
  reset: () => void;
}
