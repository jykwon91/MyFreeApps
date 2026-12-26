import { FINANCIAL_ACCOUNT_LIST_TEXT as TEXT } from "@mybookkeeper/api-client/constants/financialAccountListText";
import { useListFinancialAccountsQuery } from "@mybookkeeper/api-client/store/financialAccountsApi";
import { useListPlaidItemsQuery } from "@mybookkeeper/api-client/store/plaidApi";
import { groupFinancialAccounts } from "@mybookkeeper/api-client/utils/groupFinancialAccounts";
import { EmptyState, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { ScrollView, Text, View } from "react-native";
import { FINANCIAL_ACCOUNT_MESSAGES as MESSAGES } from "../../constants/financialAccounts";
import { useCanWrite } from "../workspace/useCanWrite";
import ConnectedBanksSection from "./ConnectedBanksSection";
import FinancialAccountSection from "./FinancialAccountSection";
import FinancialAccountsSkeleton from "./FinancialAccountsSkeleton";
import FinancialAccountsTotals from "./FinancialAccountsTotals";
import PlaidAccountMatchSheet from "./PlaidAccountMatchSheet";
import { usePlaidLinkFlow } from "./usePlaidLinkFlow";

/** Every account the person holds money in or owes on, and the banks they come from: a bank is connected or reconnected here, in the app, through Plaid Link. */
export default function FinancialAccountsScreen() {
  const { colors, spacing, fontSize } = useTheme();
  const canWrite = useCanWrite();
  const flow = usePlaidLinkFlow();
  const { currentData, error, isFetching, refetch } = useListFinancialAccountsQuery();
  const banks = useListPlaidItemsQuery();
  const { refresh, refreshControl } = useRefresh(async () => {
    await Promise.all([refetch(), banks.refetch()]);
  }, [error, banks.error]);

  const hasFailed = Boolean(error) && !currentData;
  const isLoading = !currentData && !hasFailed && (isFetching || !error);
  const groups = currentData ? groupFinancialAccounts(currentData.items) : null;
  const banksFailed = Boolean(banks.error) && !banks.currentData;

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
        {isLoading ? <FinancialAccountsSkeleton /> : null}
        {hasFailed ? (
          <EmptyState action={{ label: MESSAGES.tryAgain, loadingText: MESSAGES.retrying, isLoading: isFetching, onPress: refresh }} body={MESSAGES.tryAgainOffer} heading={MESSAGES.couldntLoad} />
        ) : null}
        {currentData && groups && currentData.items.length === 0 ? (
          <EmptyState body={canWrite ? MESSAGES.noneBodyWriter : MESSAGES.noneBody} heading={MESSAGES.noneHeading} />
        ) : null}
        {currentData && groups && currentData.items.length > 0 ? (
          <View style={{ gap: spacing.md }}>
            <FinancialAccountsTotals totals={currentData.totals} />
            <FinancialAccountSection accounts={groups.assets} title={TEXT.assets} />
            <FinancialAccountSection accounts={groups.liabilities} title={TEXT.liabilities} />
            <FinancialAccountSection accounts={groups.closed} title={TEXT.closed} />
          </View>
        ) : null}
      </ScrollView>
      {/* Beside the page, not inside its ScrollView, like every sheet. It stays until closed, even if the
          role changes meanwhile: the server then refuses the save, and the sheet says so. */}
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
