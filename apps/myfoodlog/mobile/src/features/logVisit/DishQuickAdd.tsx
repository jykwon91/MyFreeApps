import { DISH_NAME_MAX_LENGTH } from "@myfoodlog/api-client/constants/limits";
import type { Reaction } from "@myfoodlog/api-client/types/reaction";
import { characterCount } from "@platform/core/utils/characterCount";
import { FormField, LoadingButton, useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import { DISH_COPY } from "../../constants/logVisit";
import { TEST_IDS } from "../../constants/testIds";
import type { DraftDish } from "../../types/DraftDish";
import { singleLine } from "../../utils/controlCharacters";
import { newClientId } from "../../utils/newClientId";
import ReactionPicker from "../../components/ReactionPicker";

interface DishQuickAddProps {
  onAdd: (dish: DraftDish) => void;
  isFull: boolean;
}

/** A dish's name and how it was: Return adds it and leaves the field ready for the next. */
export default function DishQuickAdd({ onAdd, isFull }: DishQuickAddProps) {
  const { spacing } = useTheme();
  const [name, setName] = useState("");
  const [reaction, setReaction] = useState<Reaction | null>(null);

  function add(): void {
    const trimmed = singleLine(name);
    if (trimmed === "" || isFull) return;
    onAdd({ client_id: newClientId(), name: trimmed, reaction, order_again: null });
    setName("");
    setReaction(null);
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <FormField
        counter={characterCount(name, DISH_NAME_MAX_LENGTH)}
        editable={!isFull}
        hint={isFull ? DISH_COPY.limit : undefined}
        label={DISH_COPY.nameLabel}
        maxLength={DISH_NAME_MAX_LENGTH}
        onChangeText={setName}
        onSubmitEditing={add}
        placeholder={DISH_COPY.namePlaceholder}
        returnKeyType="done"
        submitBehavior="submit"
        testID={TEST_IDS.dishName}
        value={name}
      />
      <ReactionPicker label={DISH_COPY.reactionLabel} onChange={setReaction} testId={TEST_IDS.dishReaction} value={reaction} />
      <LoadingButton disabled={singleLine(name) === "" || isFull} onPress={add} testID={TEST_IDS.addDish} variant="secondary">
        {DISH_COPY.add}
      </LoadingButton>
    </View>
  );
}
