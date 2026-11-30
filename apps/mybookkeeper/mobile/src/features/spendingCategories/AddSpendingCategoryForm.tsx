import { FIELD_PRESETS, FormField, LoadingButton, useTheme } from "@platform/mobile";
import { type ComponentRef, useRef, useState } from "react";
import { TextInput, View } from "react-native";
import { SPENDING_CATEGORY_MESSAGES as MESSAGES, SPENDING_CATEGORY_NAME_MAX_LENGTH } from "../../constants/spendingCategories";
import { useAddSpendingCategory } from "./useAddSpendingCategory";

export default function AddSpendingCategoryForm() {
  const { spacing } = useTheme();
  const [name, setName] = useState("");
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const { add, isAdding } = useAddSpendingCategory();
  const isBlank = name.trim() === "";

  async function submit(): Promise<void> {
    if (isBlank) return;
    if (await add(name)) {
      setName("");
      inputRef.current?.focus();
    }
  }

  return (
    <View style={{ gap: spacing.md }}>
      <FormField
        {...FIELD_PRESETS.otherDetails}
        autoCapitalize="sentences"
        label={MESSAGES.addLabel}
        maxLength={SPENDING_CATEGORY_NAME_MAX_LENGTH}
        onChangeText={setName}
        onSubmitEditing={() => void submit()}
        placeholder={MESSAGES.addPlaceholder}
        ref={inputRef}
        returnKeyType="done"
        submitBehavior="submit"
        value={name}
      />
      <LoadingButton disabled={isBlank} isLoading={isAdding} loadingText={MESSAGES.adding} onPress={() => void submit()}>
        {MESSAGES.add}
      </LoadingButton>
    </View>
  );
}
