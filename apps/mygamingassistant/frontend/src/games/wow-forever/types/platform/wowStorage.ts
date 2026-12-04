/** Small synchronous text storage on this device. Nothing here throws: blocked storage reads as empty and drops writes. */
export interface WowStorage {
  read: (key: string) => string | null;
  write: (key: string, value: string) => void;
  remove: (key: string) => void;
  /** Calls `listener` when something outside this page (another tab) changed `key`, or with null when it cleared everything. */
  subscribe: (listener: (key: string | null) => void) => () => void;
}
