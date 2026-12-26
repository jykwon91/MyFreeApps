import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import { useConnectPlaidItemMutation } from "@mybookkeeper/api-client/store/plaidApi";
import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import type { PlaidAccountSelection } from "@mybookkeeper/api-client/types/plaid/plaid-account-selection";
import type { PlaidPendingConnection } from "@mybookkeeper/api-client/types/plaid/plaid-pending-connection";
import { linkableFinancialAccounts, suggestPlaidAccountMatches } from "@mybookkeeper/api-client/utils/suggestPlaidAccountMatch";
import { FormSheet, FormSheetCancelButton, LoadingButton, useTheme, useToast } from "@platform/mobile";
import { useMemo, useState } from "react";
import { Text } from "react-native";
import { BANK_CONNECTION_MESSAGES as MESSAGES, LEAVE_MATCH_COPY } from "../../constants/bankConnections";
import { plaidConnectFailure } from "../../utils/plaidConnectFailure";
import { useFormSubmit } from "../shell/useFormSubmit";
import PlaidAccountMatchRow from "./PlaidAccountMatchRow";

interface PlaidAccountMatchSheetProps {
  connection: PlaidPendingConnection;
  /** The person's accounts as the screen has them; undefined while they load. */
  accounts: readonly FinancialAccount[] | undefined;
  onClose: () => void;
}

/**
 * After Link: for each bank account, add it as new or keep it with one already tracked, so its history and
 * its synced transactions stay together, as on the website. An existing account with the same last digits
 * is chosen already. Closing asks first, since it drops the bank Link just connected.
 */
export default function PlaidAccountMatchSheet({ connection, accounts, onClose }: PlaidAccountMatchSheetProps) {
  const { colors, fontSize } = useTheme();
  const { showToast } = useToast();
  const [connect] = useConnectPlaidItemMutation();
  const { isBusy, failure, clearFailure, submit } = useFormSubmit();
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
    clearFailure();
    setSelections(current.map((selection, i) => (i === index ? next : selection)));
  }

  function optionsFor(index: number): FinancialAccount[] {
    const takenElsewhere = new Set(current.filter((_, i) => i !== index).map((s) => s.financial_account_id).filter((id): id is string => id !== null));
    return linkable.filter((account) => !takenElsewhere.has(account.id));
  }

  async function save(): Promise<void> {
    let bank: string = MSG.unknownBank;
    const landed = await submit(
      async () => {
        const item = await connect({
          public_token: connection.publicToken,
          institution_id: connection.institutionId,
          institution_name: connection.institutionName,
          accounts: current,
        }).unwrap();
        bank = item.institution_name ?? MSG.unknownBank;
      },
      plaidConnectFailure,
    );
    if (!landed) return;
    onClose();
    showToast(MSG.connected(bank));
  }

  return (
    <FormSheet discardCopy={LEAVE_MATCH_COPY} failure={failure} hasUnsavedChanges isBusy={isBusy} isOpen onRequestClose={onClose} title={MSG.matchTitle}>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MSG.matchHint}</Text>
      {connection.accounts.map((account, index) => (
        <PlaidAccountMatchRow account={account} isDisabled={isBusy} key={account.id} onChange={(next) => change(index, next)} options={optionsFor(index)} selection={current[index]} />
      ))}
      <LoadingButton disabled={accounts === undefined} isLoading={isBusy} loadingText={MSG.saving} onPress={() => void save()}>
        {MSG.save}
      </LoadingButton>
      <FormSheetCancelButton>{MESSAGES.cancel}</FormSheetCancelButton>
    </FormSheet>
  );
}
