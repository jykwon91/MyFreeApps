import { CASH_FLOW_SCOPES } from "@mybookkeeper/api-client/constants/budget";
import { CASH_FLOW_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/cashFlowMessages";
import type { CashFlowScope } from "@mybookkeeper/api-client/types/cash-flow/cash-flow-scope";
import { SegmentedControl } from "@platform/mobile";
import { MONEY_VIEWS_MESSAGES } from "../../constants/moneyViews";

interface ScopeControlProps {
  value: CashFlowScope;
  onChange: (scope: CashFlowScope) => void;
}

/** Which money a money view counts: all of it, or personal, rental or business only. */
export default function ScopeControl({ value, onChange }: ScopeControlProps) {
  return (
    <SegmentedControl
      accessibilityLabel={MSG.scopeLabel}
      onChange={onChange}
      segments={CASH_FLOW_SCOPES.map((option) => ({ value: option.key, label: option.label, accessibilityLabel: MONEY_VIEWS_MESSAGES.scopeSpoken[option.key] }))}
      value={value}
    />
  );
}
