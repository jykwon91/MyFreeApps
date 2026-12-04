import { signedInEmailIn } from "../auth/signedInEmailIn";
import { useSession } from "./useSession";

/**
 * Whose things on this phone are in view, re-rendering when that changes. At launch it's null until the
 * stored session has been read, so anything read or saved for this person has to wait on it.
 */
export function useSignedInEmail(): string | null {
  return signedInEmailIn(useSession().state);
}
