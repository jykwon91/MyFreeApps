import { HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";
import { useListFinancialAccountsQuery } from "@mybookkeeper/api-client/store/financialAccountsApi";
import { useListHoldingsQuery } from "@mybookkeeper/api-client/store/holdingsApi";
import { financialAccountLabel } from "@mybookkeeper/api-client/utils/financialAccountLabel";
import { investmentAccounts, manualInvestmentAccounts } from "@mybookkeeper/api-client/utils/investmentAccounts";
import { EmptyState, LoadingButton, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text } from "react-native";
import { ALL_INVESTMENT_ACCOUNTS, INVESTMENTS_ROUTES, INVESTMENTS_SCREEN_MESSAGES as MESSAGES } from "../../constants/investments";
import { MONEY_VIEWS_MESSAGES } from "../../constants/moneyViews";
import { useChangeAnnouncement } from "../shell/useChangeAnnouncement";
import { useWriteAccess } from "../workspace/useWriteAccess";
import HoldingSheet from "./HoldingSheet";
import InvestmentsAccountField from "./InvestmentsAccountField";
import InvestmentsBody from "./InvestmentsBody";
import InvestmentsSkeleton from "./InvestmentsSkeleton";
import { investmentsAnnouncement } from "./investmentsAnnouncement";

/** What the investment accounts hold: the account first, then the totals, the split by type and every holding. Holdings of a hand-kept account can be added, edited and removed; a synced one's can't. */
export default function InvestmentsScreen() {
  const { colors, spacing, fontSize } = useTheme();
  const access = useWriteAccess();
  const canWrite = access === "allowed";
  const accounts = useListFinancialAccountsQuery();
  const all = accounts.currentData?.items;
  const investment = investmentAccounts(all ?? []);
  // The account the person picked, kept only while it is still an investment account: the query and the picker both use this one, so the label always names what is shown.
  const [pickedId, setPickedId] = useState<string | null>(null);
  const accountId = investment.some((account) => account.id === pickedId) ? pickedId : null;
  const holdings = useListHoldingsQuery(accountId, { skip: investment.length === 0 });
  // The id, not the holding: the sheet reads it from the list on screen, so a refresh can't leave it holding a stale one.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const { refresh, refreshControl } = useRefresh(async () => {
    await Promise.all([accounts.refetch(), investment.length === 0 ? undefined : holdings.refetch()]);
  }, [accounts.error, holdings.error]);

  // currentData, never data: data keeps the last choice's answer, which would sit under the new choice's name.
  const data = holdings.currentData;
  const accountsFailed = Boolean(accounts.error) && !all;
  const holdingsFailed = Boolean(holdings.error) && !data;
  const isLoading = !accountsFailed && (!all || (investment.length > 0 && !data && !holdingsFailed));
  const manual = manualInvestmentAccounts(all ?? []);
  const scopedManual = manual.filter((account) => accountId === null || account.id === accountId);
  const canAdd = scopedManual.length > 0;
  const editing = data?.holdings.find((holding) => holding.id === editingId);
  const accountName = (choice: string): string => {
    const picked = investment.find((account) => account.id === choice);
    return picked ? financialAccountLabel(picked) : MSG.allAccounts;
  };
  const announceChangeTo = useChangeAnnouncement(accountId ?? ALL_INVESTMENT_ACCOUNTS, data, holdingsFailed, (choice, answer) => investmentsAnnouncement(accountName(choice), answer));

  function changeAccount(next: string | null): void {
    announceChangeTo(next ?? ALL_INVESTMENT_ACCOUNTS);
    setPickedId(next);
  }

  const retry = (
    <EmptyState
      action={{ label: MONEY_VIEWS_MESSAGES.tryAgain, loadingText: MONEY_VIEWS_MESSAGES.retrying, isLoading: accounts.isFetching || holdings.isFetching, onPress: refresh }}
      body={MESSAGES.loadFailedBody}
      heading={MESSAGES.loadFailedHeading}
    />
  );

  return (
    <>
      <ScrollView
        contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xl }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshControl}
        testID="investments-screen"
      >
        <StaleDataBanner isShown={Boolean((accounts.error && all) || (holdings.error && data))} />
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MSG.pageSubtitle}</Text>
        {accountsFailed ? retry : null}
        {all && investment.length === 0 ? (
          <EmptyState
            action={{ label: MSG.noAccountsAction, onPress: () => router.push(INVESTMENTS_ROUTES.financialAccounts) }}
            body={MESSAGES.noAccountsBody}
            heading={MESSAGES.noAccountsHeading}
          />
        ) : null}
        {investment.length > 1 ? <InvestmentsAccountField accountId={accountId} accounts={investment} onChange={changeAccount} /> : null}
        {canWrite && canAdd && data && data.holdings.length > 0 ? (
          <LoadingButton onPress={() => setIsAdding(true)} variant="secondary">
            {MSG.add}
          </LoadingButton>
        ) : null}
        {isLoading ? <InvestmentsSkeleton /> : null}
        {holdingsFailed ? retry : null}
        {data ? <InvestmentsBody access={access} canAddManually={canAdd} holdings={data} onAdd={() => setIsAdding(true)} onEdit={(holding) => setEditingId(holding.id)} /> : null}
      </ScrollView>
      {/* Beside the page, not inside its ScrollView: inside it the first tap on Save only closes the keyboard. */}
      {canWrite && isAdding ? <HoldingSheet accounts={scopedManual} defaultAccountId={scopedManual.length === 1 ? scopedManual[0].id : null} holding={null} onClose={() => setIsAdding(false)} /> : null}
      {canWrite && editing ? <HoldingSheet accounts={[]} defaultAccountId={null} holding={editing} key={editing.id} onClose={() => setEditingId(null)} /> : null}
    </>
  );
}
