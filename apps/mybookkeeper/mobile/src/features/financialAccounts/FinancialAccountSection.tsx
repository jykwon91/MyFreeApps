import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import type { FinancialAccountRowActions } from "../../types/FinancialAccountRowActions";
import FinancialAccountRow from "./FinancialAccountRow";

interface FinancialAccountSectionProps {
  title: string;
  accounts: readonly FinancialAccount[];
  actions: FinancialAccountRowActions | null;
}

/** A titled list of accounts; nothing at all when there are none, so an empty heading never shows. */
export default function FinancialAccountSection({ title, accounts, actions }: FinancialAccountSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (accounts.length === 0) return null;
  return (
    <View>
      <Text
        accessibilityRole="header"
        style={{ color: colors.mutedForeground, fontSize: fontSize.sm, fontWeight: "700", paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}
      >
        {title}
      </Text>
      {accounts.map((account) => (
        <FinancialAccountRow account={account} actions={actions} key={account.id} />
      ))}
    </View>
  );
}
