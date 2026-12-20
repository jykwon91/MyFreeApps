import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import {
  FINANCIAL_ACCOUNT_MESSAGES,
  FINANCIAL_ACCOUNT_SKELETON_SECTIONS,
  FINANCIAL_ACCOUNT_SKELETON_TILES,
} from "../../constants/financialAccounts";

/** Mirrors the loaded screen: the totals card, then two sections of account rows. */
export default function FinancialAccountsSkeleton() {
  const { colors, spacing, radius } = useTheme();
  return (
    <LoadingRegion label={FINANCIAL_ACCOUNT_MESSAGES.loading} testID="financial-accounts-skeleton">
      <View
        style={{ gap: spacing.sm, marginHorizontal: spacing.lg, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md }}
        testID="financial-accounts-skeleton-totals"
      >
        {FINANCIAL_ACCOUNT_SKELETON_TILES.map((tile) => (
          <View key={tile} style={{ gap: spacing.xs }}>
            <Skeleton height={14} width="50%" />
            <Skeleton height={22} width="35%" />
          </View>
        ))}
        <Skeleton height={14} width="45%" />
      </View>
      {FINANCIAL_ACCOUNT_SKELETON_SECTIONS.map((rows) => (
        <View key={rows.join()} style={{ paddingTop: spacing.md }} testID="financial-accounts-skeleton-section">
          <View style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}>
            <Skeleton height={14} width={96} />
          </View>
          {rows.map((row) => (
            <View
              key={row}
              style={{ gap: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}
              testID="financial-accounts-skeleton-row"
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Skeleton height={20} width="50%" />
                <Skeleton height={20} width={80} />
              </View>
              <Skeleton height={14} width="45%" />
              <Skeleton height={14} width="30%" />
            </View>
          ))}
        </View>
      ))}
    </LoadingRegion>
  );
}
