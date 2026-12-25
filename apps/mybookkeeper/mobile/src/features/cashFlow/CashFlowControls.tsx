import { CASH_FLOW_RANGES } from "@mybookkeeper/api-client/constants/budget";
import { CASH_FLOW_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/cashFlowMessages";
import { useListFinancialAccountsQuery } from "@mybookkeeper/api-client/store/financialAccountsApi";
import type { CashFlowQuery } from "@mybookkeeper/api-client/types/cash-flow/cash-flow-query";
import { SegmentedControl, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CASH_FLOW_SCREEN_MESSAGES as MESSAGES } from "../../constants/cashFlow";
import ScopeControl from "../moneyViews/ScopeControl";
import CashFlowAccountField from "./CashFlowAccountField";

interface CashFlowControlsProps {
  value: CashFlowQuery;
  /** Only the picked field, so a change can't carry stale values for the others. */
  onChange: (change: Partial<CashFlowQuery>) => void;
}

/** Which months, which money (all, personal, rental or business) and optionally one account. */
export default function CashFlowControls({ value, onChange }: CashFlowControlsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const accounts = useListFinancialAccountsQuery();
  return (
    <View style={{ gap: spacing.md }} testID="cash-flow-controls">
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MSG.pageSubtitle}</Text>
      <SegmentedControl
        accessibilityLabel={MSG.rangeLabel}
        onChange={(range) => onChange({ range })}
        segments={CASH_FLOW_RANGES.map((option) => ({ value: option.key, label: option.label, accessibilityLabel: MESSAGES.rangeSpoken[option.key] }))}
        value={value.range}
      />
      <ScopeControl onChange={(scope) => onChange({ scope })} value={value.scope} />
      <CashFlowAccountField accountId={value.accountId} accounts={accounts.currentData?.items ?? []} error={accounts.error} onChange={(accountId) => onChange({ accountId })} onRetry={() => void accounts.refetch()} />
    </View>
  );
}
