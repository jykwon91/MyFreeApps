import type { MobileSession } from "../types/MobileSession";
import { signedInEmailIn } from "./signedInEmailIn";

/** Whose things on this phone are in view right now, or null when nobody's signed in. */
export function signedInEmail(session: MobileSession): string | null {
  return signedInEmailIn(session.getState());
}
