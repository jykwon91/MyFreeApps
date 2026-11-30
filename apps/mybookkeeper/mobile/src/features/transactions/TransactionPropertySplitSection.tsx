import { PROPERTY_SPLIT_LABELS as L } from "@mybookkeeper/api-client/constants/propertySplitLabels";
import type { TransactionPropertySplitRequest } from "@mybookkeeper/api-client/types/transaction/TransactionPropertySplitRequest";
import { canSplit, isSplit } from "@mybookkeeper/api-client/utils/propertySplit";
import { splitSectionMode } from "@mybookkeeper/api-client/utils/splitSectionMode";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import type { PropertySplitSectionProps } from "../../types/PropertySplitSectionProps";
import { useCanWrite } from "../workspace/useCanWrite";
import PropertySplitBody from "./PropertySplitBody";
import { splitChoices } from "./propertySplitChoices";
import { useTransactionPropertySplit } from "./useTransactionPropertySplit";

/** On the transaction's detail: share one payment between several properties, change that, or undo it. */
export default function TransactionPropertySplitSection({ transaction, properties }: PropertySplitSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  const canWrite = useCanWrite();
  const [isEditing, setIsEditing] = useState(false);
  const { save, askToRemove, isSaving, isRemoving } = useTransactionPropertySplit(transaction.id);

  const splits = transaction.property_splits;
  const choices = splitChoices(properties, splits);
  if (!canWrite || (!isSplit(transaction) && !canSplit(transaction, choices.length))) return null;

  async function handleSave(request: TransactionPropertySplitRequest): Promise<void> {
    if (await save(request)) setIsEditing(false);
  }

  return (
    <View accessibilityLabel={L.heading} style={{ gap: spacing.md }} testID="property-split-section">
      <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {L.heading}
      </Text>
      <PropertySplitBody
        editor={{
          amount: transaction.amount,
          properties: choices,
          splits,
          isSaving,
          onSave: (request) => void handleSave(request),
          onCancel: () => setIsEditing(false),
        }}
        mode={splitSectionMode(isEditing, isSplit(transaction))}
        onStart={() => setIsEditing(true)}
        summary={{
          splits,
          propertyNames: new Map(properties.map((property) => [property.id, property.name])),
          canChange: choices.length > 0,
          isRemoving,
          onChange: () => setIsEditing(true),
          onRemove: askToRemove,
        }}
      />
    </View>
  );
}
