import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import { plaidApi, useCreatePlaidLinkTokenMutation, useMarkPlaidItemReconnectedMutation } from "@mybookkeeper/api-client/store/plaidApi";
import type { PlaidPendingConnection } from "@mybookkeeper/api-client/types/plaid/plaid-pending-connection";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { isRateLimited } from "@platform/core/utils/isRateLimited";
import { isNotFound } from "@platform/core/utils/isNotFound";
import { reportClientError, useToast } from "@platform/mobile";
import { useEffect, useRef, useState } from "react";
import { createPlaidLinkSession } from "react-native-plaid-link-sdk";
import type { LinkExit, LinkSuccess } from "react-native-plaid-link-sdk";
import { useDispatch } from "react-redux";
import { PLAID_LINK_ERROR_CODES, PLAID_LINK_LOAD_TIMEOUT_MS, PLAID_REPORT } from "../../constants/bankConnections";
import type { AppDispatch } from "../../lib/store";
import type { PlaidLinkBeginOptions } from "../../types/PlaidLinkBeginOptions";
import type { PlaidLinkFlow } from "../../types/PlaidLinkFlow";
import { plaidErrorOfEvent, plaidExitError, type PlaidErrorEvent } from "../../utils/plaidExitError";
import { plaidExitMessage } from "../../utils/plaidExitMessage";
import { plaidLinkPlatform } from "../../utils/plaidLinkPlatform";
import { plaidLinkStartFailure } from "../../utils/plaidLinkStartFailure";
import { reportPlaidExit } from "../../utils/reportPlaidExit";
import { toPlaidPendingConnection } from "../../utils/toPlaidPendingConnection";

/**
 * Plaid Link, in the app, from "Connect a bank", "Reconnect" or "Add investments" to its result. The server makes a Link
 * token for this phone, Plaid's SDK shows Link over the app, and what it returns is handled here: a new
 * bank waits in `pending` for the person to say what each account is; a reconnect is told to the
 * server. Leaving Link on purpose says nothing. A token that expired before Link used it is replaced
 * once; every other failure is reported with Plaid's code and said in plain words.
 *
 * One Link at a time: a ref refuses a second start in the same frame, before the buttons redraw, and
 * stays held until Link answers. Each attempt takes the first of Link's success, its exit, a failure to
 * start, or Link not loading in time, and ignores the rest: Plaid's SDK settles its session only once Link
 * has loaded, so a token Link refuses can exit before that, or (on Android) say nothing at all.
 */
export function usePlaidLinkFlow(): PlaidLinkFlow {
  const { showToast } = useToast();
  const dispatch = useDispatch<AppDispatch>();
  const [createLinkToken] = useCreatePlaidLinkTokenMutation();
  const [markReconnected] = useMarkPlaidItemReconnectedMutation();
  const [starting, setStarting] = useState<string | null | undefined>(undefined);
  const [pending, setPending] = useState<PlaidPendingConnection | null>(null);
  const isOpen = useRef(false);
  const isMounted = useRef(true);
  const lastErrorEvent = useRef<PlaidErrorEvent | null>(null);
  const loadLimit = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      clearTimeout(loadLimit.current);
    };
  }, []);

  function settle(): void {
    isOpen.current = false;
    setStarting(undefined);
  }

  async function reconnected(itemId: string, addedInvestments: boolean): Promise<void> {
    try {
      await markReconnected(itemId).unwrap();
      showToast(addedInvestments ? MSG.investmentsAdded : MSG.reconnected);
    } catch (error) {
      if (!isCancelledRequest(error)) showToast(isRateLimited(error) ? MSG.tooManyAttempts : MSG.reconnectFailed, "error");
    }
  }

  function succeeded(itemId: string | null, addInvestments: boolean, success: LinkSuccess): void {
    settle();
    if (itemId !== null) {
      void reconnected(itemId, addInvestments);
      return;
    }
    if (success.metadata.accounts.length === 0) {
      reportClientError({ description: PLAID_REPORT.noAccountsDescription, code: PLAID_REPORT.noAccountsCode, tags: PLAID_REPORT.openTags });
      showToast(MSG.linkFailed, "error");
      return;
    }
    setPending(toPlaidPendingConnection(success));
  }

  function exited(itemId: string | null, addInvestments: boolean, exit: LinkExit, mayRenew: boolean): void {
    const error = plaidExitError(exit, lastErrorEvent.current);
    // Leaving Link is no failure: both platforms send an empty error then, and no ERROR event came before it.
    if (!error) {
      settle();
      return;
    }
    const renews = error.errorCode === PLAID_LINK_ERROR_CODES.invalidLinkToken && mayRenew && isMounted.current;
    if (!renews) settle();
    reportPlaidExit(error, exit);
    if (renews) {
      void open(itemId, addInvestments, false);
      return;
    }
    showToast(plaidExitMessage(error), "error");
  }

  async function open(itemId: string | null, addInvestments: boolean, mayRenew: boolean): Promise<void> {
    let token: string;
    try {
      token = (await createLinkToken({ item_id: itemId, platform: plaidLinkPlatform(), ...(addInvestments ? { add_investments: true } : {}) }).unwrap()).link_token;
    } catch (error) {
      settle();
      if (isCancelledRequest(error)) return;
      if (itemId !== null && isNotFound(error)) dispatch(plaidApi.util.invalidateTags([{ type: "PlaidItem", id: "LIST" }]));
      showToast(plaidLinkStartFailure(error), "error");
      return;
    }
    lastErrorEvent.current = null;
    let isAnswered = false;
    function answer(handle: () => void): void {
      if (isAnswered) return;
      isAnswered = true;
      clearTimeout(loadLimit.current);
      handle();
    }
    function failedToStart(description: string, code: string, error?: unknown): void {
      settle();
      reportClientError({ description, error, code, tags: PLAID_REPORT.openTags });
      showToast(MSG.startFailed, "error");
    }
    // Cleared when Link answers, loads, or the screen goes away.
    loadLimit.current = setTimeout(
      () => answer(() => failedToStart(PLAID_REPORT.loadTimeoutDescription, PLAID_REPORT.loadTimeoutCode)),
      PLAID_LINK_LOAD_TIMEOUT_MS,
    );
    try {
      const session = await createPlaidLinkSession({
        token,
        onSuccess: (success) => answer(() => succeeded(itemId, addInvestments, success)),
        onExit: (exit) => answer(() => exited(itemId, addInvestments, exit, mayRenew)),
        onEvent: (event) => {
          lastErrorEvent.current = plaidErrorOfEvent(event) ?? lastErrorEvent.current;
        },
      });
      if (isAnswered) return;
      clearTimeout(loadLimit.current);
      await session.open();
    } catch (error) {
      answer(() => failedToStart(PLAID_REPORT.openDescription, PLAID_REPORT.openCode, error));
    }
  }

  function begin(itemId: string | null, { addInvestments = false }: PlaidLinkBeginOptions = {}): void {
    if (isOpen.current) return;
    isOpen.current = true;
    setStarting(itemId);
    void open(itemId, addInvestments, true);
  }

  return { begin, starting, pending, clearPending: () => setPending(null) };
}
