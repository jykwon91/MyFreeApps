import { FINANCIAL_ACCOUNT_LIST_TEXT as TEXT } from "@mybookkeeper/api-client/constants/financialAccountListText";
import { useListFinancialAccountsQuery } from "@mybookkeeper/api-client/store/financialAccountsApi";
import { useListPlaidItemsQuery } from "@mybookkeeper/api-client/store/plaidApi";
import { groupFinancialAccounts } from "@mybookkeeper/api-client/utils/groupFinancialAccounts";
import { EmptyState, LoadingButton, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { FINANCIAL_ACCOUNT_FORM_MESSAGES as FORM_MESSAGES } from "../../constants/financialAccountForm";
import { FINANCIAL_ACCOUNT_MESSAGES as MESSAGES } from "../../constants/financialAccounts";
import type { FinancialAccountRowActions } from "../../types/FinancialAccountRowActions";
import type { FinancialAccountSheetTarget } from "../../types/FinancialAccountSheetTarget";
import { useCanWrite } from "../workspace/useCanWrite";
import ConnectedBanksSection from "./ConnectedBanksSection";
import FinancialAccountSection from "./FinancialAccountSection";
import FinancialAccountSheet from "./FinancialAccountSheet";
import FinancialAccountsSkeleton from "./FinancialAccountsSkeleton";
import FinancialAccountsTotals from "./FinancialAccountsTotals";
import PlaidAccountMatchSheet from "./PlaidAccountMatchSheet";
import UpdateBalanceSheet from "./UpdateBalanceSheet";
import { usePlaidLinkFlow } from "./usePlaidLinkFlow";

/** Every account the person holds money in or owes on, and the banks they come from: a bank is connected or reconnected here, in the app, through Plaid Link. */
export default function FinancialAccountsScreen() {
  const { colors, spacing, fontSize } = useTheme();
  const canWrite = useCanWrite();
  const flow = usePlaidLinkFlow();
  const [sheet, setSheet] = useState<FinancialAccountSheetTarget | null>(null);
  const { currentData, error, isFetching, refetch } = useListFinancialAccountsQuery();
  const banks = useListPlaidItemsQuery();
  const { refresh, refreshControl } = useRefresh(async () => {
    await Promise.all([refetch(), banks.refetch()]);
  }, [error, banks.error]);

  const hasFailed = Boolean(error) && !currentData;
  const isLoading = !currentData && !hasFailed && (isFetching || !error);
  const groups = currentData ? groupFinancialAccounts(currentData.items) : null;
  const banksFailed = Boolean(banks.error) && !banks.currentData;
  const actions: FinancialAccountRowActions | null = canWrite
    ? { onEdit: (account) => setSheet({ kind: "edit", account }), onUpdateBalance: (account) => setSheet({ kind: "balance", account }) }
    : null;

  return (
    <>
      <ScrollView
        contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xl }}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={refreshControl}
        testID="financial-accounts-screen"
      >
        <StaleDataBanner isShown={Boolean((error && currentData) || (banks.error && banks.currentData))} />
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
          {MESSAGES.intro}
        </Text>
        <ConnectedBanksSection
          canWrite={canWrite}
          flow={flow}
          hasFailed={banksFailed}
          isRetrying={banks.isFetching}
          items={banks.currentData}
          onRetry={async () => {
            await banks.refetch();
          }}
        />
        {canWrite ? (
          <View style={{ paddingHorizontal: spacing.lg }}>
            <LoadingButton accessibilityHint={FORM_MESSAGES.addAccountHint} onPress={() => setSheet({ kind: "add" })} variant="secondary">
              {FORM_MESSAGES.add}
            </LoadingButton>
          </View>
        ) : null}
        {isLoading ? <FinancialAccountsSkeleton /> : null}
        {hasFailed ? (
          <EmptyState action={{ label: MESSAGES.tryAgain, loadingText: MESSAGES.retrying, isLoading: isFetching, onPress: refresh }} body={MESSAGES.tryAgainOffer} heading={MESSAGES.couldntLoad} />
        ) : null}
        {currentData && groups && currentData.items.length === 0 ? (
          <EmptyState
            action={canWrite ? { label: MESSAGES.addFirst, onPress: () => setSheet({ kind: "add" }) } : undefined}
            body={canWrite ? MESSAGES.noneBodyWriter : MESSAGES.noneBody}
            heading={MESSAGES.noneHeading}
          />
        ) : null}
        {currentData && groups && currentData.items.length > 0 ? (
          <View style={{ gap: spacing.md }}>
            <FinancialAccountsTotals totals={currentData.totals} />
            <FinancialAccountSection accounts={groups.assets} actions={actions} title={TEXT.assets} />
            <FinancialAccountSection accounts={groups.liabilities} actions={actions} title={TEXT.liabilities} />
            <FinancialAccountSection accounts={groups.closed} actions={actions} title={TEXT.closed} />
          </View>
        ) : null}
      </ScrollView>
      {/* Beside the page, not inside its ScrollView, like every sheet. It stays until closed, even if the
          role changes meanwhile: the server then refuses the save, and the sheet says so. */}
      {sheet?.kind === "add" ? <FinancialAccountSheet account={null} onClose={() => setSheet(null)} /> : null}
      {sheet?.kind === "edit" ? <FinancialAccountSheet account={sheet.account} key={sheet.account.id} onClose={() => setSheet(null)} /> : null}
      {sheet?.kind === "balance" ? <UpdateBalanceSheet account={sheet.account} key={sheet.account.id} onClose={() => setSheet(null)} /> : null}
      {flow.pending ? (
        <PlaidAccountMatchSheet
          accounts={currentData?.items}
          accountsFailed={hasFailed}
          connection={flow.pending}
          isRetryingAccounts={isFetching}
          key={flow.pending.publicToken}
          onClose={flow.clearPending}
          onRetryAccounts={() => void refetch()}
        />
      ) : null}
    </>
  );
}
