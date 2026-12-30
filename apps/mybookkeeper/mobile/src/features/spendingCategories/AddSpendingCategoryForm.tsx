import { characterCount } from "@platform/core/utils/characterCount";
import { FIELD_PRESETS, FormField, LoadingButton, useTheme } from "@platform/mobile";
import { type ComponentRef, useRef, useState } from "react";
import { TextInput, View } from "react-native";
import { SPENDING_CATEGORY_MESSAGES as MESSAGES, SPENDING_CATEGORY_NAME_MAX_LENGTH } from "../../constants/spendingCategories";
import { useAddSpendingCategory } from "./useAddSpendingCategory";

export default function AddSpendingCategoryForm() {
  const { spacing } = useTheme();
  const [name, setName] = useState("");
  /** What's in the field now, so a save that finishes later can tell whether it was typed over. */
  const latestName = useRef(name);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const { add, isAdding } = useAddSpendingCategory();
  const isBlank = name.trim() === "";

  async function submit(): Promise<void> {
    if (isBlank) return;
    const submitted = name.trim();
    if (await add(submitted)) {
      if (latestName.current.trim() === submitted) edit("");
      inputRef.current?.focus();
    }
  }

  function edit(text: string): void {
    latestName.current = text;
    setName(text);
  }

  return (
    <View style={{ gap: spacing.md }}>
      <FormField
        {...FIELD_PRESETS.otherDetails}
        autoCapitalize="sentences"
        label={MESSAGES.addLabel}
        counter={characterCount(name, SPENDING_CATEGORY_NAME_MAX_LENGTH)}
        maxLength={SPENDING_CATEGORY_NAME_MAX_LENGTH}
        onChangeText={edit}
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
