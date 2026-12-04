import type { InternalAxiosRequestConfig } from "axios";
import { getPlatform } from "../platform/configurePlatform";
import { sessionRenewalUnreachableError } from "../utils/sessionRenewalUnreachableError";
import { throwIfSignInChanged } from "../utils/throwIfSignInChanged";
import { isRefreshCoolingDown, refreshSessionOnce } from "./session-refresh";

/**
 * Renews the sign-in before a request goes out, for a platform whose token is missing, has run out or is
 * about to. Without an answer from the server, a token that still works is sent as it is; with none, the
 * request fails as unanswered. One started by someone who signs out while it waits is cancelled.
 *
 * Resolves to who the request was started by. The caller checks that again in the step that reads the
 * token, since the sign-in can change between this resolving and that.
 */
export async function renewBeforeSending(config: InternalAxiosRequestConfig): Promise<string | null> {
  const { tokenStore, currentAccount } = getPlatform();
  const askedBy = currentAccount?.() ?? null;
  const need = await tokenStore.renewalNeed?.();
  // At launch, who is signed in is only known once the stored sign-in has been read, which that waits for.
  const startedAs = askedBy ?? currentAccount?.() ?? null;
  if (need === undefined || need === "none") return startedAs;

  const isAnswered = !isRefreshCoolingDown() && (await refreshSessionOnce()) !== "unavailable";
  throwIfSignInChanged(startedAs, currentAccount?.());
  // Asked again: the token may have run out while the renewal was on its way.
  if (!isAnswered && (await tokenStore.renewalNeed?.()) === "required") throw sessionRenewalUnreachableError(config);
  return startedAs;
}
