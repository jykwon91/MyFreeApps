import { FINANCIAL_ACCOUNT_LIST_TEXT as TEXT } from "@mybookkeeper/api-client/constants/financialAccountListText";
import { useListFinancialAccountsQuery } from "@mybookkeeper/api-client/store/financialAccountsApi";
import { groupFinancialAccounts } from "@mybookkeeper/api-client/utils/groupFinancialAccounts";
import { EmptyState, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { ScrollView, Text, View } from "react-native";
import { FINANCIAL_ACCOUNT_MESSAGES as MESSAGES } from "../../constants/financialAccounts";
import FinancialAccountSection from "./FinancialAccountSection";
import FinancialAccountsSkeleton from "./FinancialAccountsSkeleton";
import FinancialAccountsTotals from "./FinancialAccountsTotals";

/** Every account the person holds money in or owes on, read-only: bank linking and edits stay on the website. */
export default function FinancialAccountsScreen() {
  const { colors, spacing, fontSize } = useTheme();
  const { currentData, error, isFetching, refetch } = useListFinancialAccountsQuery();
  const { refresh, refreshControl } = useRefresh(async () => {
    await refetch();
  }, error);

  const hasFailed = Boolean(error) && !currentData;
  const isLoading = !currentData && !hasFailed && (isFetching || !error);
  const groups = currentData ? groupFinancialAccounts(currentData.items) : null;

  return (
    <ScrollView
      contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xl }}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={refreshControl}
      testID="financial-accounts-screen"
    >
      <StaleDataBanner isShown={Boolean(error && currentData)} />
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
        {MESSAGES.intro}
      </Text>
      {isLoading ? <FinancialAccountsSkeleton /> : null}
      {hasFailed ? (
        <EmptyState action={{ label: MESSAGES.tryAgain, loadingText: MESSAGES.retrying, isLoading: isFetching, onPress: refresh }} body={MESSAGES.tryAgainOffer} heading={MESSAGES.couldntLoad} />
      ) : null}
      {currentData && groups && currentData.items.length === 0 ? (
        <EmptyState body={MESSAGES.noneBody} heading={MESSAGES.noneHeading} />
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
  );
}
