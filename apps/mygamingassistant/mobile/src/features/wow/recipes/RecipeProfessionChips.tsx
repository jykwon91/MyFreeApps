import { professionIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { RecipeProfession } from "@mygamingassistant/api-client/wow/types/recipes/recipeProfession";
import { ChipButton, SEGMENT_GROUP_ROLE, useTheme } from "@platform/mobile";
import { useEffect, useRef, type ComponentRef } from "react";
import { ScrollView, View } from "react-native";
import {
  RECIPE_PROFESSION_ICON_SIZE,
  RECIPES_MESSAGES,
  RECIPES_TEST_IDS,
} from "../../../constants/wowRecipes";
import GameIcon from "../shared/GameIcon";

interface RecipeProfessionChipsProps {
  /** The profession shown; undefined = every one. */
  value: RecipeProfession | undefined;
  onChange: (profession: RecipeProfession | undefined) => void;
  icons: WowIconFile | null;
}

/** "All" or one profession with its in-game icon, in one row that slides sideways. */
export default function RecipeProfessionChips({
  value,
  onChange,
  icons,
}: RecipeProfessionChipsProps) {
  const { spacing } = useTheme();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef(new Map<string, number>());
  // A link can open the screen with a profession picked that is off to the right: slide the row to it.
  useEffect(() => {
    const x = value === undefined ? 0 : offsets.current.get(value);
    if (x !== undefined)
      scroll.current?.scrollTo({
        x: Math.max(0, x - spacing.lg),
        animated: false,
      });
  }, [value, spacing.lg]);
  return (
    <ScrollView
      accessibilityLabel={RECIPES_MESSAGES.professionLegend}
      accessibilityRole={SEGMENT_GROUP_ROLE.radio}
      contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}
      horizontal
      ref={scroll}
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      testID={RECIPES_TEST_IDS.professions}
    >
      <ChipButton
        isChecked={value === undefined}
        isSingleChoice
        label={RECIPES_MESSAGES.all}
        onPress={() => onChange(undefined)}
      />
      {RECIPES_MESSAGES.professions.map((profession) => (
        <View
          key={profession}
          onLayout={(event) => {
            offsets.current.set(profession, event.nativeEvent.layout.x);
            if (value === profession)
              scroll.current?.scrollTo({
                x: Math.max(0, event.nativeEvent.layout.x - spacing.lg),
                animated: false,
              });
          }}
        >
          <ChipButton
            accessibilityLabel={`${RECIPES_MESSAGES.professionLegend}: ${RECIPES_MESSAGES.professionLabels[profession]}`}
            icon={
              <GameIcon
                icon={icons ? professionIcon(profession, icons) : null}
                kind="profession"
                size={RECIPE_PROFESSION_ICON_SIZE}
              />
            }
            isChecked={value === profession}
            isSingleChoice
            label={RECIPES_MESSAGES.professionLabels[profession]}
            onPress={() =>
              onChange(value === profession ? undefined : profession)
            }
          />
        </View>
      ))}
    </ScrollView>
  );
}
