import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { familyOwnAbilities } from "@mygamingassistant/api-client/wow/lib/hunterPets/familyOwnAbilities";
import { familyModifierLine } from "@mygamingassistant/api-client/wow/lib/hunterPets/formatHunterPets";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { HunterFamily } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterFamily";
import type { PetAbility } from "@mygamingassistant/api-client/wow/types/hunterPets/petAbility";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PET_ICON_SIZE, PET_MESSAGES } from "../../../constants/wowHunterPets";
import GameIcon from "../shared/GameIcon";
import LinkRow from "../shared/LinkRow";

interface FamilyRowProps {
  family: HunterFamily;
  families: readonly HunterFamily[];
  abilities: readonly PetAbility[];
  /** It's the family the other lists are narrowed to. */
  isPicked: boolean;
  onPress: () => void;
}

/** One family: its modifiers, what it eats and the abilities that set it apart. */
export default function FamilyRow({ family, families, abilities, isPicked, onPress }: FamilyRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const own = familyOwnAbilities(family.id, abilities, families).map((ability) => ability.name);
  const lines = [familyModifierLine(family), HUNTER_PETS_COPY.diet(family.diet), own.length > 0 ? PET_MESSAGES.ownAbilities(own) : null];
  const spoken = [family.name, family.isNew ? HUNTER_PETS_COPY.newInForever : null, isPicked ? PET_MESSAGES.picked : null, ...lines];
  return (
    <LinkRow label={spoken.filter(Boolean).join(", ")} leading={<GameIcon icon={fileIcon(family.icon)} size={PET_ICON_SIZE} />} onPress={onPress}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{family.name}</Text>
        {family.isNew ? <Chip label={HUNTER_PETS_COPY.newInForever} /> : null}
        {isPicked ? <Chip label={PET_MESSAGES.picked} /> : null}
      </View>
      {lines.map((line) =>
        line ? (
          <Text key={line} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
            {line}
          </Text>
        ) : null,
      )}
    </LinkRow>
  );
}
