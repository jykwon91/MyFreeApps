import { EmptyState, LoadingRegion, SectionError, Skeleton, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { HOME_SECTION_RETRY, MONEY_ANALYSIS_LINK } from "../../constants/home";
import { MONEY_ANALYSIS_MESSAGES } from "../../constants/moneyAnalysis";
import type { HomeNumbersProps } from "../../types/HomeNumbersProps";
import { isEmptySummary } from "../moneyAnalysis/moneyAnalysisDisplay";
import HomeCard from "./HomeCard";
import HomeLinkRow from "./HomeLinkRow";
import { numbersFailedMessage, periodHasMonths } from "./homeDisplay";
import MonthlyChart from "./MonthlyChart";
import MonthlyChartSkeleton from "./MonthlyChartSkeleton";
import NumbersCard from "./NumbersCard";
import PropertyTotals from "./PropertyTotals";
import WhereItWent from "./WhereItWent";
import WhereItWentSkeleton from "./WhereItWentSkeleton";
import { SKELETON_FACT_HEIGHT } from "../../constants/skeleton";

export default function HomeNumbers({ summary, period, scope, isFiltered, isFetching, onShowEverything, onRetry }: HomeNumbersProps) {
  const { spacing } = useTheme();

  if (summary && isFiltered && isEmptySummary(summary)) {
    return (
      <EmptyState
        action={{ label: MONEY_ANALYSIS_MESSAGES.clear, onPress: onShowEverything }}
        body={MONEY_ANALYSIS_MESSAGES.noneBody}
        heading={MONEY_ANALYSIS_MESSAGES.noneHeading}
      />
    );
  }
  if (summary) {
    return (
      <>
        <NumbersCard period={period} summary={summary} />
        <MonthlyChart byMonth={summary.by_month} scope={scope} />
        <PropertyTotals period={period} properties={summary.by_property} />
        <WhereItWent byCategory={summary.by_category} period={period} scope={scope} />
        <HomeLinkRow label="Explore all your numbers" onPress={() => router.navigate(MONEY_ANALYSIS_LINK)} />
      </>
    );
  }
  if (isFetching) {
    return (
      <>
        <LoadingRegion label="Loading your numbers" style={{ gap: spacing.sm }} testID="home-numbers-skeleton">
          <Skeleton height={14} width="20%" />
          <Skeleton height={36} width="55%" />
          <Skeleton height={SKELETON_FACT_HEIGHT} width="70%" />
        </LoadingRegion>
        {periodHasMonths(period) ? <MonthlyChartSkeleton /> : null}
        <WhereItWentSkeleton />
      </>
    );
  }
  return (
    <HomeCard title="Your numbers">
      <SectionError message={numbersFailedMessage(period)} onRetry={onRetry} retryLabel={HOME_SECTION_RETRY} />
    </HomeCard>
  );
}
