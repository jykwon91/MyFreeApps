import { REPEATED_ERROR_KEYS_MAX, REPEATED_ERROR_WINDOW_MS } from "../constants/clientErrors";
import type { ClientErrorGate } from "../types/clientError/client-error-gate";
import type { ClientErrorGateOptions } from "../types/clientError/client-error-gate-options";

/** A gate for one reporter: an error in a render loop sends one report, and nothing floods the server. */
export function createClientErrorGate({
  max,
  windowMs = REPEATED_ERROR_WINDOW_MS,
  keysMax = REPEATED_ERROR_KEYS_MAX,
}: ClientErrorGateOptions): ClientErrorGate {
  let sent = 0;
  const lastSeen = new Map<string, number>();
  return {
    full: () => sent >= max,
    isRepeat(key, now) {
      const last = lastSeen.get(key);
      // Deleted first so the set puts it last: the map's first key is always the one seen longest ago.
      lastSeen.delete(key);
      lastSeen.set(key, now);
      if (lastSeen.size > keysMax) lastSeen.delete(lastSeen.keys().next().value as string);
      return last !== undefined && now - last < windowMs;
    },
    take() {
      if (sent >= max) return false;
      sent += 1;
      return true;
    },
    reset() {
      sent = 0;
      lastSeen.clear();
    },
  };
}
