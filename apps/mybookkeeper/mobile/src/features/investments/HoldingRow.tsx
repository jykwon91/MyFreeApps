import { HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";
import type { Holding } from "@mybookkeeper/api-client/types/investments/holding";
import { holdingLabel } from "@mybookkeeper/api-client/utils/holdingLabel";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { INVESTMENTS_SCREEN_MESSAGES as MESSAGES } from "../../constants/investments";
import MoneyRow from "../money/MoneyRow";
import { moneyRowLabel } from "../money/moneyRowLabel";
import InvestmentsMissingRow from "./InvestmentsMissingRow";
import { holdingHint } from "./holdingWords";

interface HoldingRowProps {
  holding: Holding;
  /** Named under the holding when the list spans every account. */
  showAccount: boolean;
  /** Only a hand-kept holding can change, and only for someone who may write; a synced one, and a viewer's, only reads. */
  canEdit: boolean;
  onEdit: (holding: Holding) => void;
}

/** One holding: its value, then how much of it at what price, what it cost and how it has done, in words. A hand-kept one opens to edit. */
export default function HoldingRow({ holding, showAccount, canEdit, onEdit }: HoldingRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const label = holdingLabel(holding);
  const base = holdingHint(holding, showAccount);
  const hint = holding.is_manual ? base : { shown: `${base.shown}\n${MSG.syncedFromBank}`, spoken: `${base.spoken}. ${MSG.syncedFromBank}` };
  const testID = `holding-${holding.id}`;
  const isEditable = canEdit && holding.is_manual;
  const row =
    holding.value_cents === null ? (
      <InvestmentsMissingRow hint={hint} isLabelStrong label={label} testID={`${testID}-row`} value={MESSAGES.valueNotAvailable} />
    ) : (
      <MoneyRow cents={holding.value_cents} currency={holding.currency} hint={hint} isLabelStrong label={label} testID={`${testID}-row`} />
    );
  const content = (
    <View style={{ gap: spacing.xs }}>
      {row}
      {isEditable ? <Text style={{ color: colors.primary, fontSize: fontSize.sm, fontWeight: "600" }}>{MSG.edit}</Text> : null}
    </View>
  );

  if (!isEditable) return <View testID={testID}>{content}</View>;
  const spoken = holding.value_cents === null ? `${label}, ${MESSAGES.valueNotAvailable}. ${hint.spoken}` : moneyRowLabel(label, holding.value_cents, holding.currency, hint);
  return (
    <Pressable
      accessibilityHint={MESSAGES.editHint}
      accessibilityLabel={spoken}
      accessibilityRole="button"
      onPress={() => onEdit(holding)}
      style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}
      testID={testID}
    >
      {/* The row's own label is already on the button; reading its parts again would make a screen reader stop twice. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{content}</View>
    </Pressable>
  );
}
