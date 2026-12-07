import { recipeHref } from "@mygamingassistant/api-client/wow/lib/recipes/recipeHref";
import type { RecipeProfession } from "@mygamingassistant/api-client/wow/types/recipes/recipeProfession";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";
import WowLink from "../../shared/WowLink";

interface CharacterRecipeNameProps {
  name: string;
  /** What the Recipes page calls the profession; null where it lists none, so the name stays plain. */
  profession: RecipeProfession | null;
}

/** A known recipe's name: a link to the Recipes page once the app has it, plain text until then. */
export default function CharacterRecipeName({ name, profession }: CharacterRecipeNameProps) {
  const { colors, spacing, fontSize } = useTheme();
  const plain = <Text style={{ paddingVertical: spacing.xs, fontSize: fontSize.sm, color: colors.foreground }}>{name}</Text>;
  if (profession === null) return plain;
  return (
    <WowLink fallback={plain} href={recipeHref({ name, profession })}>
      {(open) => (
        <Pressable accessibilityRole="link" onPress={open} style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}>
          <Text style={{ fontSize: fontSize.sm, color: colors.primary }}>{name}</Text>
        </Pressable>
      )}
    </WowLink>
  );
}
