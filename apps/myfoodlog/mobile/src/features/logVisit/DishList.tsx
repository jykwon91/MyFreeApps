import { REACTION_LABEL } from "@myfoodlog/api-client/constants/reactions";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { DISH_COPY } from "../../constants/logVisit";
import type { DraftDish } from "../../types/DraftDish";

interface DishListProps {
  dishes: readonly DraftDish[];
  onRemove: (clientId: string) => void;
  disabled: boolean;
}

/** The dishes added so far, each removable. */
export default function DishList({ dishes, onRemove, disabled }: DishListProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (dishes.length === 0) return null;
  return (
    <View>
      {dishes.map((dish) => (
        <View key={dish.client_id} style={{ flexDirection: "row", alignItems: "center", minHeight: MIN_TOUCH_TARGET, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <View style={{ flex: 1, paddingVertical: spacing.sm }}>
            <Text style={{ color: colors.foreground, fontSize: fontSize.md }}>{dish.name}</Text>
            {dish.reaction === null ? null : <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{REACTION_LABEL[dish.reaction]}</Text>}
          </View>
          <Pressable
            accessibilityLabel={DISH_COPY.remove(dish.name)}
            accessibilityRole="button"
            disabled={disabled}
            onPress={() => onRemove(dish.client_id)}
            style={{ minWidth: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ color: colors.mutedForeground, fontSize: fontSize.md }}>✕</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}
