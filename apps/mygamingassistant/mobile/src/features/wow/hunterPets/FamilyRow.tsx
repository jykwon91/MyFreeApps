import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { familyOwnAbilities } from "@mygamingassistant/api-client/wow/lib/hunterPets/familyOwnAbilities";
import { familyModifierLine } from "@mygamingassistant/api-client/wow/lib/hunterPets/formatHunterPets";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { HunterFamily } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterFamily";
import type { PetAbility } from "@mygamingassistant/api-client/wow/types/hunterPets/petAbility";
import { Chip, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { PET_ICON_SIZE, PET_MESSAGES } from "../../../constants/wowHunterPets";
import GameIcon from "../shared/GameIcon";

interface FamilyRowProps {
  family: HunterFamily;
  families: readonly HunterFamily[];
  abilities: readonly PetAbility[];
  /** It's the family the other lists are narrowed to. */
  isPicked: boolean;
  onPress: () => void;
}

/**
 * One family to pick: its modifiers, what it eats and the abilities that set it apart. Picking one changes the list
 * in place, so it's drawn as a choice, without the mark of a row that opens a screen.
 */
export default function FamilyRow({ family, families, abilities, isPicked, onPress }: FamilyRowProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const own = familyOwnAbilities(family.id, abilities, families).map((ability) => ability.name);
  const lines = [familyModifierLine(family), HUNTER_PETS_COPY.diet(family.diet), own.length > 0 ? PET_MESSAGES.notEveryFamilyLearns(own) : null];
  const spoken = [family.name, family.isNew ? HUNTER_PETS_COPY.newInForever : null, ...lines];
  return (
    <Pressable
      accessibilityLabel={spoken.filter(Boolean).join(", ")}
      accessibilityRole="button"
      accessibilityState={{ selected: isPicked }}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        flexDirection: "row",
        alignItems: "flex-start",
        gap: spacing.sm,
        padding: spacing.md,
        borderWidth: 1,
        borderRadius: radius.md,
        borderColor: isPicked ? colors.primary : colors.border,
        backgroundColor: pressed ? colors.muted : colors.card,
      })}
    >
      <GameIcon icon={fileIcon(family.icon)} size={PET_ICON_SIZE} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{family.name}</Text>
          {family.isNew ? <Chip label={HUNTER_PETS_COPY.newInForever} /> : null}
          {isPicked ? <Chip label={PET_MESSAGES.picked} tone="info" /> : null}
        </View>
        {lines.map((line) =>
          line ? (
            <Text key={line} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
              {line}
            </Text>
          ) : null,
        )}
      </View>
    </Pressable>
  );
}
