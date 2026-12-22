import { useCallback, useEffect, useRef } from "react";
import { ASK_LIMITS } from "../../data/ask/askLimits";
import { HumanCheckError } from "../../lib/ask/humanCheckError";
import { useTurnstileToken } from "../useTurnstileToken";
import type { AskTurnstileWaiter } from "../../types/ask/askTurnstileWaiter";
import type { AskTurnstileState } from "../../types/ask/askTurnstileState";

function abortError(): Error {
  const error = new Error("Aborted");
  error.name = "AbortError";
  return error;
}

/**
 * One Turnstile token per question. The widget sits under the composer and
 * fetches a token in the background; a question waits for it if it hasn't
 * arrived yet, and taking it resets the widget so the next question gets its
 * own (tokens are single-use). A check that takes too long fails the question (with the
 * check started over for Try again) instead of leaving it waiting; a widget error that Cloudflare retries by itself is left to do so. Tool-result calls carry the ticket, not a token.
 */
export function useAskTurnstile(): AskTurnstileState {
  const widget = useTurnstileToken();
  const { token, needsToken, reset } = widget;
  const tokenRef = useRef("");
  const waitersRef = useRef<AskTurnstileWaiter[]>([]);

  useEffect(() => {
    tokenRef.current = token;
    if (token === "") return;
    const waiters = waitersRef.current;
    waitersRef.current = [];
    for (const waiter of waiters) waiter.resolve(token);
  }, [token]);

  const takeToken = useCallback(
    async (signal: AbortSignal): Promise<string> => {
      if (!needsToken) return "";
      if (signal.aborted) throw abortError();
      const next =
        tokenRef.current ||
        (await new Promise<string>((resolve, reject) => {
          const leave = () => {
            clearTimeout(timer);
            signal.removeEventListener("abort", onAbort);
            waitersRef.current = waitersRef.current.filter((w) => w !== waiter);
          };
          const waiter: AskTurnstileWaiter = {
            resolve: (value) => {
              leave();
              resolve(value);
            },
            reject: (error) => {
              leave();
              reject(error);
            },
          };
          const onAbort = () => waiter.reject(abortError());
          const timer = setTimeout(() => {
            reset();
            waiter.reject(new HumanCheckError());
          }, ASK_LIMITS.humanCheckWaitMs);
          waitersRef.current.push(waiter);
          signal.addEventListener("abort", onAbort, { once: true });
        }));
      tokenRef.current = "";
      reset();
      return next;
    },
    [needsToken, reset],
  );

  return { widget, takeToken };
}
