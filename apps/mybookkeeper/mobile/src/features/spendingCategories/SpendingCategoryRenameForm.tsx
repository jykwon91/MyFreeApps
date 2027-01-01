import { characterCount } from "@platform/core/utils/characterCount";
import { FIELD_PRESETS, FormField, LoadingButton, useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import { SPENDING_CATEGORY_MESSAGES as MESSAGES, SPENDING_CATEGORY_NAME_MAX_LENGTH } from "../../constants/spendingCategories";
import type { SpendingCategoryRenameFormProps } from "../../types/SpendingCategoryRenameFormProps";

export default function SpendingCategoryRenameForm({ initialName, isSaving, onSave, onCancel }: SpendingCategoryRenameFormProps) {
  const { spacing } = useTheme();
  const [name, setName] = useState(initialName);

  const isBlank = name.trim() === "";

  async function save(): Promise<void> {
    if (isBlank) return;
    if (await onSave(name)) onCancel();
  }

  return (
    <View style={{ gap: spacing.md }}>
      <FormField
        {...FIELD_PRESETS.otherDetails}
        autoCapitalize="sentences"
        autoFocus
        editable={!isSaving}
        label={MESSAGES.renameLabel}
        counter={characterCount(name, SPENDING_CATEGORY_NAME_MAX_LENGTH)}
        maxLength={SPENDING_CATEGORY_NAME_MAX_LENGTH}
        onChangeText={setName}
        onSubmitEditing={() => void save()}
        returnKeyType="done"
        value={name}
      />
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <LoadingButton disabled={isBlank} isLoading={isSaving} loadingText={MESSAGES.saving} onPress={() => void save()} style={{ flex: 1 }}>
          {MESSAGES.save}
        </LoadingButton>
        <LoadingButton disabled={isSaving} onPress={onCancel} style={{ flex: 1 }} variant="secondary">
          {MESSAGES.cancel}
        </LoadingButton>
      </View>
    </View>
  );
}
