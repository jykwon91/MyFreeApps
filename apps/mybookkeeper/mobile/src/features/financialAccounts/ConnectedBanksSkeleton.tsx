import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { BANK_CONNECTION_SKELETON_ROWS } from "../../constants/bankConnections";

/** Mirrors the loaded rows: a bank's name, its account count and its status line. */
export default function ConnectedBanksSkeleton() {
  const { colors, spacing } = useTheme();
  return (
    <LoadingRegion label={MSG.loading} testID="connected-banks-skeleton">
      {BANK_CONNECTION_SKELETON_ROWS.map((row) => (
        <View
          key={row}
          style={{ gap: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}
          testID="connected-banks-skeleton-row"
        >
          <Skeleton height={20} width="45%" />
          <Skeleton height={14} width="25%" />
          <Skeleton height={14} width="40%" />
        </View>
      ))}
    </LoadingRegion>
  );
}
