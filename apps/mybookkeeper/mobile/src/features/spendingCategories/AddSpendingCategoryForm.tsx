import { FIELD_PRESETS, FormField, LoadingButton, useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import { SPENDING_CATEGORY_MESSAGES as MESSAGES, SPENDING_CATEGORY_NAME_MAX_LENGTH } from "../../constants/spendingCategories";
import { useAddSpendingCategory } from "./useAddSpendingCategory";

export default function AddSpendingCategoryForm() {
  const { spacing } = useTheme();
  const [name, setName] = useState("");
  const { add, isAdding } = useAddSpendingCategory();
  const isBlank = name.trim() === "";

  async function submit(): Promise<void> {
    if (isBlank) return;
    if (await add(name)) setName("");
  }

  return (
    <View style={{ gap: spacing.md }}>
      <FormField
        {...FIELD_PRESETS.otherDetails}
        autoCapitalize="sentences"
        editable={!isAdding}
        label={MESSAGES.addLabel}
        maxLength={SPENDING_CATEGORY_NAME_MAX_LENGTH}
        onChangeText={setName}
        onSubmitEditing={() => void submit()}
        placeholder={MESSAGES.addPlaceholder}
        returnKeyType="done"
        value={name}
      />
      <LoadingButton disabled={isBlank} isLoading={isAdding} loadingText={MESSAGES.adding} onPress={() => void submit()}>
        {MESSAGES.add}
      </LoadingButton>
    </View>
  );
}
