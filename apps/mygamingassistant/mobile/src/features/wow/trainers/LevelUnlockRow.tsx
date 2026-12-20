import { unlockTags } from "@mygamingassistant/api-client/wow/lib/trainers/unlockTags";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { LevelUnlock } from "@mygamingassistant/api-client/wow/types/trainers/levelUnlock";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { TRAINER_UNLOCK_ICON_SIZE } from "../../../constants/wowTrainers";
import GameIcon from "../shared/GameIcon";
import SpellTag from "../spellbook/SpellTag";

/** "Fireball (Rank 3)" with how you learn it when it isn't the trainer, and who can (or which demon). */
export default function LevelUnlockRow({ unlock }: { unlock: LevelUnlock }) {
  const { colors, spacing, fontSize } = useTheme();
  const tags = unlockTags(unlock);
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <GameIcon icon={fileIcon(unlock.icon)} kind="spell" size={TRAINER_UNLOCK_ICON_SIZE} />
        <Text style={{ flex: 1, fontSize: fontSize.md, color: colors.foreground }}>
          <Text style={{ fontWeight: "600" }}>{unlock.name}</Text>
          {unlock.rank ? <Text style={{ color: colors.mutedForeground }}>{` (${unlock.rank})`}</Text> : null}
        </Text>
      </View>
      {tags.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, paddingLeft: TRAINER_UNLOCK_ICON_SIZE + spacing.sm }}>
          {tags.map((tag) => (
            <SpellTag key={tag} label={tag} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
