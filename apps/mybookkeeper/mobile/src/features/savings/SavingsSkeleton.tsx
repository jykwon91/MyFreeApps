import { SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import { CHIP_HEIGHT, LoadingRegion, MIN_TOUCH_TARGET, Skeleton, TextLineSkeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { SAVINGS_SKELETON_CHIPS, SAVINGS_SKELETON_IDEA_ROWS, SAVINGS_SKELETON_SUMMARY_ROWS } from "../../constants/savings";
import SkeletonCard from "../moneyViews/SkeletonCard";

interface SavingsSkeletonProps {
  /** False for a viewer, who is shown no controls once loaded. */
  showsControls: boolean;
}

/** Mirrors the loaded screen: the summary card (title, total, two dated rows), the controls (button, runs line, switch; not for a viewer), the category chips, an idea card per row (title and amount, chips), then the note. */
export default function SavingsSkeleton({ showsControls }: SavingsSkeletonProps) {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={MSG.loading} style={{ gap: spacing.lg }} testID="savings-skeleton">
      <SkeletonCard testID="savings-skeleton-summary">
        <TextLineSkeleton fontSize={fontSize.md} fontWeight="600" width="50%" />
        <TextLineSkeleton fontSize={fontSize.xl} width="45%" />
        {SAVINGS_SKELETON_SUMMARY_ROWS.map((row) => (
          <View key={row} style={{ flexDirection: "row", justifyContent: "space-between" }} testID="savings-skeleton-summary-row">
            <TextLineSkeleton fontSize={fontSize.sm} width="30%" />
            <TextLineSkeleton fontSize={fontSize.sm} width="30%" />
          </View>
        ))}
      </SkeletonCard>
      {showsControls ? (
        <View style={{ gap: spacing.sm }} testID="savings-skeleton-controls">
          <Skeleton height={MIN_TOUCH_TARGET} />
          <TextLineSkeleton fontSize={fontSize.xs} width="60%" />
          <Skeleton height={MIN_TOUCH_TARGET} />
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: spacing.sm }} testID="savings-skeleton-chips">
        {SAVINGS_SKELETON_CHIPS.map((chip) => (
          <Skeleton height={MIN_TOUCH_TARGET} key={chip} testID="savings-skeleton-chip" width={96} />
        ))}
      </View>
      {SAVINGS_SKELETON_IDEA_ROWS.map((row) => (
        <SkeletonCard key={row} testID="savings-skeleton-idea">
          <View style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", gap: spacing.sm }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <TextLineSkeleton fontSize={fontSize.md} width="50%" />
              <TextLineSkeleton fontSize={fontSize.md} width="25%" />
            </View>
            <Skeleton height={CHIP_HEIGHT} width="45%" />
          </View>
        </SkeletonCard>
      ))}
      <TextLineSkeleton fontSize={fontSize.xs} text={MSG.disclaimer} />
    </LoadingRegion>
  );
}
