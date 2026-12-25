import { PERSONAL_FINANCES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/personalFinancesMessages";
import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { HOME_CHART_HEIGHT } from "../../constants/home";
import {
  PERSONAL_FINANCES_SKELETON_CATEGORY_ROWS,
  PERSONAL_FINANCES_SKELETON_INCOME_ROWS,
  PERSONAL_FINANCES_SKELETON_TOTALS,
} from "../../constants/personalFinances";

/** Mirrors the loaded body: the note, the totals card, the chart card, then the income and spending breakdown cards. */
export default function PersonalFinancesSkeleton() {
  const { colors, spacing, radius } = useTheme();
  const card = { gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.lg };
  const shareRow = (key: string) => (
    <View key={key} style={{ gap: spacing.xs }} testID="personal-finances-skeleton-share-row">
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Skeleton height={16} width="35%" />
        <Skeleton height={16} width="25%" />
      </View>
      <Skeleton height={6} />
    </View>
  );
  return (
    <LoadingRegion label={MSG.loading} style={{ gap: spacing.md }} testID="personal-finances-skeleton">
      <Skeleton height={14} width="80%" />
      <View style={card} testID="personal-finances-skeleton-totals">
        <Skeleton height={20} width="35%" />
        {PERSONAL_FINANCES_SKELETON_TOTALS.map((row) => (
          <View key={row} style={{ flexDirection: "row", justifyContent: "space-between" }} testID="personal-finances-skeleton-total-row">
            <Skeleton height={16} width="35%" />
            <Skeleton height={16} width="30%" />
          </View>
        ))}
      </View>
      <View style={card} testID="personal-finances-skeleton-chart">
        <Skeleton height={20} width="40%" />
        <Skeleton height={HOME_CHART_HEIGHT} />
      </View>
      <View style={card} testID="personal-finances-skeleton-income">
        <Skeleton height={20} width="45%" />
        {PERSONAL_FINANCES_SKELETON_INCOME_ROWS.map(shareRow)}
      </View>
      <View style={card} testID="personal-finances-skeleton-categories">
        <Skeleton height={20} width="35%" />
        {PERSONAL_FINANCES_SKELETON_CATEGORY_ROWS.map(shareRow)}
      </View>
    </LoadingRegion>
  );
}
