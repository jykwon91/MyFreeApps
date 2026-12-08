import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { CharacterTalentListEntry } from "@mygamingassistant/api-client/wow/types/character/characterTalentListEntry";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { CHARACTER_ITEM_ICON_SIZE, CHARACTER_MESSAGES, CHARACTER_TEST_IDS } from "../../../../constants/wowCharacter";
import { TALENT_MESSAGES } from "../../../../constants/wowTalents";
import GameIcon from "../../shared/GameIcon";

interface CharacterTalentRowProps {
  entry: CharacterTalentListEntry;
  onOpen: () => void;
}

/** One talent the character has points in: icon, name and rank. A tap opens its text. */
export default function CharacterTalentRow({ entry, onOpen }: CharacterTalentRowProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { talent, rank, maxRank } = entry;
  return (
    <Pressable
      accessibilityLabel={CHARACTER_MESSAGES.talentRowLabel(talent.name, rank, maxRank)}
      accessibilityRole="button"
      onPress={onOpen}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        padding: spacing.sm,
        borderWidth: 1,
        borderRadius: radius.md,
        borderColor: colors.border,
        backgroundColor: pressed ? colors.muted : colors.background,
      })}
      testID={CHARACTER_TEST_IDS.talentRow}
    >
      <GameIcon icon={fileIcon(talent.icon)} size={CHARACTER_ITEM_ICON_SIZE} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{talent.name}</Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{TALENT_MESSAGES.rank(rank, maxRank)}</Text>
      </View>
    </Pressable>
  );
}
