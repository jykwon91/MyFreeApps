import { PROPERTY_SPLIT_LABELS as L } from "@mybookkeeper/api-client/constants/propertySplitLabels";
import { MIN_SPLIT_PROPERTIES } from "@mybookkeeper/api-client/constants/propertySplitLimits";
import type { TransactionPropertySplitRequest } from "@mybookkeeper/api-client/types/transaction/TransactionPropertySplitRequest";
import { canSplit, isSplit } from "@mybookkeeper/api-client/utils/propertySplit";
import { splitSectionMode } from "@mybookkeeper/api-client/utils/splitSectionMode";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import type { PropertySplitSectionProps } from "../../types/PropertySplitSectionProps";
import { useCanWrite } from "../workspace/useCanWrite";
import PropertySplitBody from "./PropertySplitBody";
import PropertySplitLoading from "./PropertySplitLoading";
import { useTransactionPropertySplit } from "./useTransactionPropertySplit";

/** On the transaction's detail: share one payment between several properties, change that, or undo it. */
export default function TransactionPropertySplitSection({ transaction, properties, loadError }: PropertySplitSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  const canWrite = useCanWrite();
  const [isEditing, setIsEditing] = useState(false);
  const { save, askToRemove, isSaving, isRemoving } = useTransactionPropertySplit(transaction.id);

  const splits = transaction.property_splits;
  const alreadySplit = isSplit(transaction);
  // Without the property names a share would read as a deleted property, so the section waits for them.
  const canOffer = properties !== undefined && canSplit(transaction, properties.length);
  if (!canWrite || (!alreadySplit && !canOffer)) return null;

  async function handleSave(request: TransactionPropertySplitRequest): Promise<void> {
    if (await save(request)) setIsEditing(false);
  }

  return (
    <View style={{ gap: spacing.md }} testID="property-split-section">
      <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {L.heading}
      </Text>
      {properties === undefined ? (
        <PropertySplitLoading loadError={loadError} />
      ) : (
        <PropertySplitBody
          editor={{
            amount: transaction.amount,
            properties,
            splits,
            isSaving,
            onSave: (request) => void handleSave(request),
            onCancel: () => setIsEditing(false),
          }}
          mode={splitSectionMode(isEditing, alreadySplit)}
          onStart={() => setIsEditing(true)}
          summary={{
            splits,
            propertyNames: new Map(properties.map((property) => [property.id, property.name])),
            canChange: properties.length >= MIN_SPLIT_PROPERTIES,
            isRemoving,
            onChange: () => setIsEditing(true),
            onRemove: askToRemove,
          }}
        />
      )}
    </View>
  );
}
