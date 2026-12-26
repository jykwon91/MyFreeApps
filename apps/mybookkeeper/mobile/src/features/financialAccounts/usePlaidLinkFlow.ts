import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import { plaidApi, useCreatePlaidLinkTokenMutation, useMarkPlaidItemReconnectedMutation } from "@mybookkeeper/api-client/store/plaidApi";
import type { PlaidPendingConnection } from "@mybookkeeper/api-client/types/plaid/plaid-pending-connection";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { isNotFound } from "@platform/core/utils/isNotFound";
import { reportClientError, useToast } from "@platform/mobile";
import { useEffect, useRef, useState } from "react";
import { createPlaidLinkSession } from "react-native-plaid-link-sdk";
import type { LinkError, LinkExit, LinkSuccess } from "react-native-plaid-link-sdk";
import { useDispatch } from "react-redux";
import { PLAID_LINK_ERROR_CODES, PLAID_LINK_LOAD_TIMEOUT_MS, PLAID_REPORT } from "../../constants/bankConnections";
import type { AppDispatch } from "../../lib/store";
import type { PlaidLinkFlow } from "../../types/PlaidLinkFlow";
import { plaidExitMessage } from "../../utils/plaidExitMessage";
import { plaidLinkPlatform } from "../../utils/plaidLinkPlatform";
import { plaidLinkStartFailure } from "../../utils/plaidLinkStartFailure";
import { toPlaidPendingConnection } from "../../utils/toPlaidPendingConnection";

const REPORT_TAGS = { provider: PLAID_REPORT.provider, operation: PLAID_REPORT.openOperation };

function reportExit(error: LinkError, exit: LinkExit): void {
  reportClientError({
    description: PLAID_REPORT.exitDescription(error, exit.metadata),
    code: error.errorCode,
    tags: { provider: PLAID_REPORT.provider, operation: PLAID_REPORT.exitOperation },
  });
}

/**
 * Plaid Link, in the app, from "Connect a bank" or "Reconnect" to its result. The server makes a Link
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

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  function settle(): void {
    isOpen.current = false;
    setStarting(undefined);
  }

  async function reconnected(itemId: string): Promise<void> {
    try {
      await markReconnected(itemId).unwrap();
      showToast(MSG.reconnected);
    } catch (error) {
      if (!isCancelledRequest(error)) showToast(MSG.reconnectFailed, "error");
    }
  }

  function succeeded(itemId: string | null, success: LinkSuccess): void {
    settle();
    if (itemId !== null) {
      void reconnected(itemId);
      return;
    }
    if (success.metadata.accounts.length === 0) {
      reportClientError({ description: PLAID_REPORT.noAccountsDescription, code: PLAID_REPORT.noAccountsCode, tags: REPORT_TAGS });
      showToast(MSG.linkFailed, "error");
      return;
    }
    setPending(toPlaidPendingConnection(success));
  }

  function exited(itemId: string | null, exit: LinkExit, mayRenew: boolean): void {
    const { error } = exit;
    if (!error) {
      settle();
      return;
    }
    const renews = error.errorCode === PLAID_LINK_ERROR_CODES.invalidLinkToken && mayRenew && isMounted.current;
    if (!renews) settle();
    reportExit(error, exit);
    if (renews) {
      void open(itemId, false);
      return;
    }
    showToast(plaidExitMessage(error), "error");
  }

  async function open(itemId: string | null, mayRenew: boolean): Promise<void> {
    let token: string;
    try {
      token = (await createLinkToken({ item_id: itemId, platform: plaidLinkPlatform() }).unwrap()).link_token;
    } catch (error) {
      settle();
      if (isCancelledRequest(error)) return;
      if (itemId !== null && isNotFound(error)) dispatch(plaidApi.util.invalidateTags([{ type: "PlaidItem", id: "LIST" }]));
      showToast(plaidLinkStartFailure(error), "error");
      return;
    }
    let isAnswered = false;
    function answer(handle: () => void): void {
      if (isAnswered) return;
      isAnswered = true;
      clearTimeout(loadLimit);
      handle();
    }
    function failedToStart(description: string, code: string, error?: unknown): void {
      settle();
      reportClientError({ description, error, code, tags: REPORT_TAGS });
      showToast(MSG.startFailed, "error");
    }
    const loadLimit = setTimeout(
      () => answer(() => failedToStart(PLAID_REPORT.loadTimeoutDescription, PLAID_REPORT.loadTimeoutCode)),
      PLAID_LINK_LOAD_TIMEOUT_MS,
    );
    try {
      const session = await createPlaidLinkSession({
        token,
        onSuccess: (success) => answer(() => succeeded(itemId, success)),
        onExit: (exit) => answer(() => exited(itemId, exit, mayRenew)),
        onEvent: () => undefined,
      });
      if (isAnswered) return;
      clearTimeout(loadLimit);
      await session.open();
    } catch (error) {
      answer(() => failedToStart(PLAID_REPORT.openDescription, PLAID_REPORT.openCode, error));
    }
  }

  function begin(itemId: string | null): void {
    if (isOpen.current) return;
    isOpen.current = true;
    setStarting(itemId);
    void open(itemId, true);
  }

  return { begin, starting, pending, clearPending: () => setPending(null) };
}
