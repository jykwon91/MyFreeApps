import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import { useConnectPlaidItemMutation } from "@mybookkeeper/api-client/store/plaidApi";
import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import type { PlaidAccountSelection } from "@mybookkeeper/api-client/types/plaid/plaid-account-selection";
import type { PlaidPendingConnection } from "@mybookkeeper/api-client/types/plaid/plaid-pending-connection";
import { linkableFinancialAccounts, suggestPlaidAccountMatches } from "@mybookkeeper/api-client/utils/suggestPlaidAccountMatch";
import { plaidMatchAccountsState } from "@mybookkeeper/api-client/utils/plaidMatchAccountsState";
import { plaidConnectFailure } from "@mybookkeeper/api-client/utils/plaidConnectFailure";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { FormSheet, FormSheetCancelButton, LoadingButton, SectionError, useTheme, useToast } from "@platform/mobile";
import { useMemo, useState } from "react";
import { Text } from "react-native";
import { BANK_CONNECTION_MESSAGES as MESSAGES, LEAVE_MATCH_COPY } from "../../constants/bankConnections";
import PlaidAccountMatchRow from "./PlaidAccountMatchRow";

interface PlaidAccountMatchSheetProps {
  connection: PlaidPendingConnection;
  /** The person's accounts as the screen has them; undefined until they load. */
  accounts: readonly FinancialAccount[] | undefined;
  /** The accounts didn't load: without them no account could be suggested, so saving waits for a retry. */
  accountsFailed: boolean;
  isRetryingAccounts: boolean;
  onRetryAccounts: () => void;
  onClose: () => void;
}

/**
 * After Link: for each bank account, add it as new or keep it with one already tracked, so its history and
 * its synced transactions stay together, as on the website. An existing account with the same last digits
 * is chosen already. Closing asks first, since it drops the bank Link just connected.
 *
 * Link's public token works once, and the server spends it before anything can fail, so a failed save closes
 * the sheet and says what happened (connect again, or check whether it saved) instead of offering a retry.
 */
export default function PlaidAccountMatchSheet({ connection, accounts, accountsFailed, isRetryingAccounts, onRetryAccounts, onClose }: PlaidAccountMatchSheetProps) {
  const { colors, fontSize } = useTheme();
  const { showToast } = useToast();
  const [connect] = useConnectPlaidItemMutation();
  const [isBusy, setIsBusy] = useState(false);
  const accountsState = plaidMatchAccountsState(accounts, accountsFailed);
  const linkable = useMemo(() => linkableFinancialAccounts(accounts ?? []), [accounts]);
  const [selections, setSelections] = useState<PlaidAccountSelection[] | null>(null);

  const current = useMemo<PlaidAccountSelection[]>(() => {
    if (selections !== null) return selections;
    const suggested = suggestPlaidAccountMatches(connection.accounts, linkable);
    return connection.accounts.map((account) => ({
      plaid_account_id: account.id,
      financial_account_id: suggested[account.id] ?? null,
      default_transaction_scope: "personal",
    }));
  }, [selections, connection.accounts, linkable]);

  function change(index: number, next: PlaidAccountSelection): void {
    setSelections(current.map((selection, i) => (i === index ? next : selection)));
  }

  function optionsFor(index: number): FinancialAccount[] {
    const takenElsewhere = new Set(current.filter((_, i) => i !== index).map((s) => s.financial_account_id).filter((id): id is string => id !== null));
    return linkable.filter((account) => !takenElsewhere.has(account.id));
  }

  async function save(): Promise<void> {
    setIsBusy(true);
    let bank: string;
    try {
      const item = await connect({
        public_token: connection.publicToken,
        institution_id: connection.institutionId,
        institution_name: connection.institutionName,
        accounts: current,
      }).unwrap();
      bank = item.institution_name ?? MSG.unknownBank;
    } catch (error) {
      setIsBusy(false);
      // Its public token may be spent either way, so the sheet never stays open to save it again.
      onClose();
      // A cancelled request has been moved on from (a sign-out or workspace switch): nothing to tell.
      if (!isCancelledRequest(error)) showToast(plaidConnectFailure(error), "error");
      return;
    }
    onClose();
    showToast(MSG.connected(bank));
  }

  return (
    <FormSheet discardCopy={LEAVE_MATCH_COPY} hasUnsavedChanges isBusy={isBusy} isOpen onRequestClose={onClose} title={MSG.matchTitle}>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MSG.matchHint}</Text>
      {accountsState === "failed" ? (
        <SectionError isRetrying={isRetryingAccounts} message={MESSAGES.matchAccountsFailed} onRetry={onRetryAccounts} retryLabel={MESSAGES.matchAccountsRetry} retryingLabel={MESSAGES.retrying} />
      ) : null}
      {connection.accounts.map((account, index) => (
        <PlaidAccountMatchRow account={account} isDisabled={isBusy} key={account.id} onChange={(next) => change(index, next)} options={optionsFor(index)} selection={current[index]} />
      ))}
      <LoadingButton disabled={accountsState !== "ready"} isLoading={isBusy} loadingText={MSG.saving} onPress={save}>
        {MSG.save}
      </LoadingButton>
      <FormSheetCancelButton>{MESSAGES.cancel}</FormSheetCancelButton>
    </FormSheet>
  );
}
