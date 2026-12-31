import { DISH_NAME_MAX_LENGTH } from "@myfoodlog/api-client/constants/limits";
import { characterCount } from "@platform/core/utils/characterCount";
import { FormField, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import ReactionPicker from "../../components/ReactionPicker";
import { FINISH_VISIT_COPY } from "../../constants/finishVisit";
import { TEST_IDS } from "../../constants/testIds";
import type { DraftDish } from "../../types/DraftDish";

interface EditableDishRowProps {
  dish: DraftDish;
  onChange: (dish: DraftDish) => void;
  onRemove: (clientId: string) => void;
  disabled: boolean;
}

/** A dish still to be saved: its name and how it was can be changed, or it can be taken off. */
export default function EditableDishRow({ dish, onChange, onRemove, disabled }: EditableDishRowProps) {
  const { colors, spacing, fontSize, radius } = useTheme();
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
      <FormField
        counter={characterCount(dish.name, DISH_NAME_MAX_LENGTH)}
        editable={!disabled}
        label={FINISH_VISIT_COPY.dishName}
        maxLength={DISH_NAME_MAX_LENGTH}
        onChangeText={(name) => onChange({ ...dish, name })}
        testID={TEST_IDS.finishDishName(dish.client_id)}
        value={dish.name}
      />
      <ReactionPicker
        label={FINISH_VISIT_COPY.dishReaction}
        onChange={(reaction) => onChange({ ...dish, reaction })}
        testId={(value) => TEST_IDS.finishDishReaction(dish.client_id, value)}
        value={dish.reaction}
      />
      <Pressable
        accessibilityLabel={FINISH_VISIT_COPY.dishRemove(dish.name)}
        accessibilityRole="button"
        disabled={disabled}
        onPress={() => onRemove(dish.client_id)}
        style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", alignSelf: "flex-start" }}
        testID={TEST_IDS.finishDishRemove(dish.client_id)}
      >
        <Text style={{ color: colors.destructiveText, fontSize: fontSize.sm }}>{FINISH_VISIT_COPY.removeButton}</Text>
      </Pressable>
    </View>
  );
}
