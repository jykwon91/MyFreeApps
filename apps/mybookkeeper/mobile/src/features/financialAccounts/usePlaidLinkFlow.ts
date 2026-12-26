import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import { plaidApi, useCreatePlaidLinkTokenMutation, useMarkPlaidItemReconnectedMutation } from "@mybookkeeper/api-client/store/plaidApi";
import type { PlaidPendingConnection } from "@mybookkeeper/api-client/types/plaid/plaid-pending-connection";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { isNotFound } from "@platform/core/utils/isNotFound";
import { reportClientError, useToast } from "@platform/mobile";
import { useRef, useState } from "react";
import { createPlaidLinkSession } from "react-native-plaid-link-sdk";
import type { LinkError, LinkExit, LinkSuccess } from "react-native-plaid-link-sdk";
import { useDispatch } from "react-redux";
import { PLAID_LINK_ERROR_CODES, PLAID_REPORT } from "../../constants/bankConnections";
import type { AppDispatch } from "../../lib/store";
import type { PlaidLinkFlow } from "../../types/PlaidLinkFlow";
import { plaidExitMessage } from "../../utils/plaidExitMessage";
import { plaidLinkPlatform } from "../../utils/plaidLinkPlatform";
import { plaidLinkStartFailure } from "../../utils/plaidLinkStartFailure";
import { toPlaidPendingConnection } from "../../utils/toPlaidPendingConnection";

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
 * stays held until Link calls back, since a token Link refuses can exit without Link ever loading.
 */
export function usePlaidLinkFlow(): PlaidLinkFlow {
  const { showToast } = useToast();
  const dispatch = useDispatch<AppDispatch>();
  const [createLinkToken] = useCreatePlaidLinkTokenMutation();
  const [markReconnected] = useMarkPlaidItemReconnectedMutation();
  const [starting, setStarting] = useState<string | null | undefined>(undefined);
  const [pending, setPending] = useState<PlaidPendingConnection | null>(null);
  const isOpen = useRef(false);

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
    reportExit(error, exit);
    if (error.errorCode === PLAID_LINK_ERROR_CODES.invalidLinkToken && mayRenew) {
      void open(itemId, false);
      return;
    }
    settle();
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
    // Link can call back before its session promise settles, or instead of it; once it has, Link has answered.
    let hasAnswered = false;
    try {
      const session = await createPlaidLinkSession({
        token,
        onSuccess: (success) => {
          hasAnswered = true;
          succeeded(itemId, success);
        },
        onExit: (exit) => {
          hasAnswered = true;
          exited(itemId, exit, mayRenew);
        },
        onEvent: () => undefined,
      });
      await session.open();
    } catch (error) {
      if (hasAnswered) return;
      settle();
      reportClientError({ description: PLAID_REPORT.openDescription, error, code: PLAID_REPORT.openCode, tags: { provider: PLAID_REPORT.provider, operation: PLAID_REPORT.openOperation } });
      showToast(MSG.startFailed, "error");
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
