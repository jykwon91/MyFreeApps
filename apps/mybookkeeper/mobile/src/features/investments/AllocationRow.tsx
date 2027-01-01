import { SECURITY_TYPE_LABELS } from "@mybookkeeper/api-client/constants/securityTypes";
import type { HoldingAllocation } from "@mybookkeeper/api-client/types/investments/holding-allocation";
import { formatShare } from "@mybookkeeper/api-client/utils/holdingFormat";
import { ProgressBar, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { INVESTMENTS_SCREEN_MESSAGES as MESSAGES } from "../../constants/investments";
import MoneyRow from "../money/MoneyRow";
import { allocationHint } from "./holdingWords";

interface AllocationRowProps {
  slice: HoldingAllocation;
  currency: string;
}

/** One type of holding: its value and its share of the total in words, with a bar that a screen reader skips because the words say the same. */
export default function AllocationRow({ slice, currency }: AllocationRowProps) {
  const { spacing } = useTheme();
  const label = SECURITY_TYPE_LABELS[slice.security_type];
  const hint = allocationHint(slice.percent) ?? { shown: MESSAGES.shareNotAvailable, spoken: MESSAGES.shareNotAvailable };
  const testID = `investments-allocation-${slice.security_type}`;
  return (
    <View style={{ gap: spacing.xs }}>
      <MoneyRow cents={slice.value_cents} currency={currency} hint={hint} isLabelStrong label={label} testID={testID} />
      {slice.percent === null ? null : (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={`${testID}-bar`}>
          <ProgressBar accessibilityLabel={label} completed={slice.percent} total={100} valueText={formatShare(slice.percent)} />
        </View>
      )}
    </View>
  );
}
