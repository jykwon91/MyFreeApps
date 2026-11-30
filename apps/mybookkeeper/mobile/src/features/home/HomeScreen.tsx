import { useGetDocumentSummaryQuery } from "@mybookkeeper/api-client/store/documentsApi";
import { useGetPropertiesQuery } from "@mybookkeeper/api-client/store/propertiesApi";
import { useGetInsurancePremiumComparisonQuery } from "@mybookkeeper/api-client/store/insurancePoliciesApi";
import { useGetPendingReceiptsQuery } from "@mybookkeeper/api-client/store/rentReceiptsApi";
import { useGetSummaryQuery, useGetSummaryYearsQuery } from "@mybookkeeper/api-client/store/summaryApi";
import { useGetTransactionReviewCountQuery } from "@mybookkeeper/api-client/store/transactionsApi";
import { useGetUtilityPlanRateComparisonQuery, useGetUtilityPlanRenewalAlertsQuery } from "@mybookkeeper/api-client/store/utilityPlansApi";
import { activePropertyIds } from "@mybookkeeper/api-client/utils/activePropertyIds";
import { ALL_SUMMARY_CATEGORIES, filterSummaryByCategories, isCategoryFilterActive } from "@mybookkeeper/api-client/utils/categoryFilter";
import { EmptyState, LoadingRegion, SectionError, SegmentedControl, Skeleton, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { HOME_PERIODS, HOME_RECEIPTS_ARGS, HOME_SECTION_RETRY, MONEY_ANALYSIS_LINK, type HomePeriod } from "../../constants/home";
import { TRANSACTION_PERIOD } from "../../constants/transactionFilters";
import { MONEY_ANALYSIS_MESSAGES } from "../../constants/moneyAnalysis";
import { useToday } from "../../lib/useToday";
import type { AnalysisScope } from "../../types/AnalysisScope";
import DemoWelcomeNotice from "../demoWelcome/DemoWelcomeNotice";
import PropertyPickerField from "../analyticsControls/PropertyPickerField";
import CategoryPickerField from "../moneyAnalysis/CategoryPickerField";
import { isEmptySummary } from "../moneyAnalysis/moneyAnalysisDisplay";
import { periodRange } from "../transactions/transactionFilters";
import { useCanWrite } from "../workspace/useCanWrite";
import WorkspaceOfflineNotice from "../workspace/WorkspaceOfflineNotice";
import HomeAlerts from "./HomeAlerts";
import HomeCard from "./HomeCard";
import HomeLinkRow from "./HomeLinkRow";
import { numbersFailedMessage, periodHasMonths } from "./homeDisplay";
import MonthlyChart from "./MonthlyChart";
import MonthlyChartSkeleton from "./MonthlyChartSkeleton";
import NumbersCard from "./NumbersCard";
import PropertyTotals from "./PropertyTotals";
import WaitingCard from "./WaitingCard";
import WhereItWent from "./WhereItWent";
import WhereItWentSkeleton from "./WhereItWentSkeleton";
import { HomeRefreshContext } from "./HomeRefreshContext";
import { useHomeRefreshRegistry } from "./useHomeRefreshRegistry";

export default function HomeScreen() {
  const { spacing } = useTheme();
  const canWrite = useCanWrite();
  const today = useToday();
  const [period, setPeriod] = useState<HomePeriod>(TRANSACTION_PERIOD.THIS_MONTH);
  // Not kept between visits, as on the web Dashboard.
  const [propertyIds, setPropertyIds] = useState<string[]>([]);
  const [categories, setCategories] = useState<Set<string>>(() => new Set(ALL_SUMMARY_CATEGORIES));
  const propertiesQuery = useGetPropertiesQuery();
  const properties = propertiesQuery.data ?? [];
  const isFilteringCategories = isCategoryFilterActive(categories);
  const isFiltered = propertyIds.length > 0 || isFilteringCategories;
  // Every property chosen is no property filter, so the totals match what a number opens.
  const activeIds = useMemo(() => activePropertyIds(propertyIds, properties.length), [propertyIds, properties.length]);
  const summaryParams = useMemo(() => {
    const range = periodRange(period, today);
    return { startDate: range.start_date, endDate: range.end_date, propertyIds: activeIds };
  }, [period, today, activeIds]);
  const scope = useMemo<AnalysisScope>(
    () => ({
      startDate: summaryParams.startDate,
      endDate: summaryParams.endDate,
      propertyIds: activeIds,
      categories: isFilteringCategories ? [...categories] : undefined,
    }),
    [summaryParams, activeIds, categories, isFilteringCategories],
  );
  const showEverything = () => {
    setPropertyIds([]);
    setCategories(new Set(ALL_SUMMARY_CATEGORIES));
  };

  // currentData, never data: switching period or properties must not show the other choice's numbers.
  const summary = useGetSummaryQuery(summaryParams);
  // The category filter narrows what came back, as the web Dashboard does; the server's own totals otherwise.
  const shown = useMemo(
    () => (summary.currentData && isFilteringCategories ? filterSummaryByCategories(summary.currentData, categories) : summary.currentData),
    [summary.currentData, categories, isFilteringCategories],
  );
  const years = useGetSummaryYearsQuery();
  const reviewCount = useGetTransactionReviewCountQuery();
  const documents = useGetDocumentSummaryQuery();
  const receipts = useGetPendingReceiptsQuery(HOME_RECEIPTS_ARGS, { skip: !canWrite });
  const renewals = useGetUtilityPlanRenewalAlertsQuery();
  const utilityRates = useGetUtilityPlanRateComparisonQuery();
  const insurancePremiums = useGetInsurancePremiumComparisonQuery();
  const alerts = [renewals, utilityRates, insurancePremiums];

  // The cards (waiting, alerts) register their own queries, so a card gaining a query can't be left out of a pull.
  const { register, refetchCards } = useHomeRefreshRegistry();
  const { refreshControl } = useRefresh(
    () => Promise.all([summary.refetch(), years.refetch(), reviewCount.refetch(), documents.refetch(), propertiesQuery.refetch(), refetchCards()]),
    [summary.error, years.error, reviewCount.error, documents.error, canWrite ? receipts.error : undefined, ...alerts.map((alert) => alert.error)],
  );

  const hasNothingYet = years.data?.length === 0 && reviewCount.data?.count === 0 && documents.data?.total === 0;
  const isShowingOldData = Boolean(
    (summary.isError && summary.currentData) ||
      (reviewCount.isError && reviewCount.data) ||
      (documents.isError && documents.data) ||
      (receipts.isError && receipts.data) ||
      alerts.some((alert) => alert.isError && alert.data),
  );

  return (
    <HomeRefreshContext.Provider value={register}>
    <ScrollView
      contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg }}
      refreshControl={refreshControl}
      testID="home-screen"
    >
      <WorkspaceOfflineNotice />
      <StaleDataBanner isShown={isShowingOldData} />
      <DemoWelcomeNotice />
      {hasNothingYet ? (
        <EmptyState
          action={canWrite ? { label: "Take a photo", onPress: () => router.push("/camera") } : undefined}
          body={canWrite ? "Snap a receipt and I'll start your books." : "Numbers will show up here once someone adds a document."}
          heading="Nothing here yet"
        />
      ) : (
        <>
          <WaitingCard />
          <HomeAlerts />
          <SegmentedControl accessibilityLabel="Which period to show" onChange={setPeriod} segments={HOME_PERIODS} value={period} />
          <View style={{ gap: spacing.md }}>
            <PropertyPickerField onChange={setPropertyIds} properties={properties} selectedIds={propertyIds} />
            <CategoryPickerField onChange={setCategories} selected={categories} />
          </View>
          {shown && isFiltered && isEmptySummary(shown) ? (
            <EmptyState
              action={{ label: MONEY_ANALYSIS_MESSAGES.clear, onPress: showEverything }}
              body={MONEY_ANALYSIS_MESSAGES.noneBody}
              heading={MONEY_ANALYSIS_MESSAGES.noneHeading}
            />
          ) : shown ? (
            <>
              <NumbersCard period={period} summary={shown} />
              <MonthlyChart byMonth={shown.by_month} scope={scope} />
              <PropertyTotals period={period} properties={shown.by_property} />
              <WhereItWent byCategory={shown.by_category} period={period} scope={scope} />
              <HomeLinkRow label="Explore all your numbers" onPress={() => router.navigate(MONEY_ANALYSIS_LINK)} />
            </>
          ) : summary.isFetching ? (
            <>
              <LoadingRegion label="Loading your numbers" style={{ gap: spacing.sm }} testID="home-numbers-skeleton">
                <Skeleton height={14} width="20%" />
                <Skeleton height={36} width="55%" />
                <Skeleton height={44} width="70%" />
              </LoadingRegion>
              {periodHasMonths(period) ? <MonthlyChartSkeleton /> : null}
              <WhereItWentSkeleton />
            </>
          ) : (
            <HomeCard title="Your numbers">
              <SectionError
                message={numbersFailedMessage(period)}
                onRetry={async () => {
                  await summary.refetch();
                }}
                retryLabel={HOME_SECTION_RETRY}
              />
            </HomeCard>
          )}
        </>
      )}
    </ScrollView>
    </HomeRefreshContext.Provider>
  );
}
