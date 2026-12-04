import { CanceledError } from "axios";
import type { InternalAxiosRequestConfig } from "axios";
import { SIGNED_IN_ELSEWHERE_MESSAGE } from "../constants/sessionRefresh";
import { getPlatform } from "../platform/configurePlatform";
import { sessionRenewalUnreachableError } from "../utils/sessionRenewalUnreachableError";
import { isRefreshCoolingDown, refreshSessionOnce } from "./session-refresh";

/**
 * Renews the sign-in before a request goes out, if the platform says it has to be. Rejects, so the
 * request isn't sent, when the renewal gets no answer, which reads as no response, or when someone else
 * has signed in meanwhile. A sign-in the server has ended doesn't stop it: it goes as nobody's.
 */
export async function renewBeforeSending(config: InternalAxiosRequestConfig): Promise<void> {
  const { tokenStore, currentAccount } = getPlatform();
  const startedAs = currentAccount?.() ?? null;
  if (await tokenStore.needsRenewal?.()) {
    const isAnswered = !isRefreshCoolingDown() && (await refreshSessionOnce()) !== "unavailable";
    // Signed out while it was on its way, there's no sign-in left to wait for.
    if (!isAnswered && currentAccount?.() !== null) throw sessionRenewalUnreachableError(config);
  }
  const now = currentAccount?.() ?? null;
  if (startedAs !== null && now !== null && now !== startedAs) throw new CanceledError(SIGNED_IN_ELSEWHERE_MESSAGE);
}
