import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { BeastTeaching } from "@mygamingassistant/api-client/wow/types/hunterPets/beastTeaching";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { TAUGHT_ICON_SIZE } from "../../../constants/wowHunterPets";
import GameIcon from "../shared/GameIcon";

/** One ability rank a beast teaches: its icon and name. */
export default function TaughtAbility({ teaching }: { teaching: BeastTeaching }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
      <GameIcon icon={fileIcon(teaching.icon)} size={TAUGHT_ICON_SIZE} />
      <Text style={{ flexShrink: 1, fontSize: fontSize.sm, color: colors.foreground }}>
        {HUNTER_PETS_COPY.taughtRank(teaching.abilityName, teaching.rank)}
      </Text>
    </View>
  );
}
