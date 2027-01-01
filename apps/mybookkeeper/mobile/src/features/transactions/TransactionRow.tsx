import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import { CAPITAL_IMPROVEMENT_LABEL } from "@mybookkeeper/api-client/constants/capitalImprovementLabels";
import { Chip, ClampedText, ListRowTitle, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { memo } from "react";
import { Pressable, Text, View } from "react-native";
import { POSSIBLE_DUPLICATE_LABEL } from "../../constants/duplicates";
import { categoryLabel, displayAmount, isMoneyIn, rowAccessibilityLabel, shortDate, statusLabel, transactionName } from "./transactionDisplay";

function TransactionRow({
  transaction,
  propertyName,
  accountName = null,
  onPress,
  onLongPress,
  isSelected,
  isPossibleDuplicate = false,
}: {
  transaction: Transaction;
  propertyName: string | null;
  /** The account the money moved in, or null while accounts load or when the row has none. */
  accountName?: string | null;
  /** Handed the transaction so one handler serves every row and the row can stay memoized. */
  onPress: (transaction: Transaction) => void;
  /** Starts picking several, from this one. Not offered to someone who can't change anything. */
  onLongPress?: (transaction: Transaction) => void;
  /** Set while picking several: the row then ticks on and off instead of opening. */
  isSelected?: boolean;
  /** The transaction sits in a suspected-duplicate pair waiting for review. */
  isPossibleDuplicate?: boolean;
}) {
  const isPicking = isSelected !== undefined;
  const { colors, spacing, fontSize } = useTheme();
  const details = [shortDate(transaction.transaction_date), categoryLabel(transaction.category), propertyName, accountName]
    .filter(Boolean)
    .join(" · ");

  return (
    <Pressable
      accessibilityLabel={rowAccessibilityLabel(transaction, propertyName, accountName)}
      accessibilityHint={onLongPress && !isPicking ? "Press and hold to select several" : undefined}
      accessibilityRole={isPicking ? "checkbox" : "button"}
      accessibilityState={isPicking ? { checked: isSelected } : undefined}
      onLongPress={isPicking || !onLongPress ? undefined : () => onLongPress(transaction)}
      onPress={() => onPress(transaction)}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        gap: spacing.xs,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: pressed ? colors.muted : colors.background,
      })}
    >
      <ListRowTitle
        aside={
          <Text
            style={{
              fontSize: fontSize.md,
              fontWeight: "600",
              fontVariant: ["tabular-nums"],
              color: isMoneyIn(transaction) ? colors.positiveText : colors.foreground,
            }}
          >
            {displayAmount(transaction)}
          </Text>
        }
        leading={
          isPicking ? (
            <Text accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: fontSize.md, color: isSelected ? colors.primary : colors.mutedForeground }}>
              {isSelected ? "☑" : "☐"}
            </Text>
          ) : null
        }
        title={transactionName(transaction)}
      />
      <ClampedText numberOfLines={1} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {details}
      </ClampedText>
      {transaction.status === "approved" && !transaction.is_capital_improvement && !isPossibleDuplicate ? null : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
          {transaction.status === "approved" ? null : <Chip label={statusLabel(transaction.status)} />}
          {isPossibleDuplicate ? <Chip label={POSSIBLE_DUPLICATE_LABEL} /> : null}
          {transaction.is_capital_improvement ? <Chip label={CAPITAL_IMPROVEMENT_LABEL} /> : null}
        </View>
      )}
    </Pressable>
  );
}

export default memo(TransactionRow);
