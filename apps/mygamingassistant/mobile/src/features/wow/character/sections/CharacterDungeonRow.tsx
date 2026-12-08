import {
  belowRequiredLevel,
  dungeonDetail,
  dungeonGuideHref,
  dungeonStatus,
  dungeonStatusText,
  dungeonStatusTone,
  dungeonTitle,
  fitsNow,
} from "@mygamingassistant/api-client/wow/lib/character/characterDungeons";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import type { CharacterDungeon } from "@mygamingassistant/api-client/wow/types/character/characterDungeon";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHARACTER_MESSAGES, CHARACTER_TEST_IDS } from "../../../../constants/wowCharacter";
import { TONE_CHIP } from "../../../../constants/wowToneChips";
import { wowPhoneHref } from "../../../../utils/wowPhoneHref";
import TextLink from "../../shared/TextLink";
import WowLink from "../../shared/WowLink";

interface CharacterDungeonRowProps {
  dungeon: CharacterDungeon;
  /** The character's level, for "Fits you now" and "needs level". */
  level: number;
}

/** One dungeon: its name and final boss, its level, and in words whether it is done. One the character can't enter yet is dimmed, and says what level it needs. */
export default function CharacterDungeonRow({ dungeon, level }: CharacterDungeonRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const status = dungeonStatus(dungeon);
  const fits = fitsNow(dungeon, level);
  const title = dungeonTitle(dungeon);
  const detail = dungeonDetail(dungeon, level);
  const statusText = dungeonStatusText(dungeon);
  // Dimmed by colour, not by fading the text, which would fall short of readable.
  const dimmed = belowRequiredLevel(dungeon, level);
  const guide = dungeonGuideHref(dungeon);
  // A link inside a row read as one piece couldn't be reached, so a row with a live link is read part by part.
  const isLinked = guide !== null && wowPhoneHref(guide) !== null;
  const name = (
    <Text style={{ fontSize: fontSize.md, fontWeight: dimmed ? "400" : "600", color: dimmed ? colors.mutedForeground : colors.foreground }}>{title}</Text>
  );
  return (
    <View
      accessible={!isLinked}
      accessibilityLabel={CHARACTER_MESSAGES.dungeonLabel(title, detail, fits, statusText)}
      style={{ gap: spacing.xs, paddingVertical: spacing.sm, borderTopWidth: 1, borderColor: colors.border }}
      testID={CHARACTER_TEST_IDS.dungeonRow}
    >
      {guide ? <WowLink fallback={name} href={guide}>{(open) => <TextLink isMuted={dimmed} label={title} onPress={open} />}</WowLink> : name}
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{detail}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {fits ? <Chip label={CHARACTER_COPY.fitsNow} tone="info" /> : null}
        <Chip label={statusText} tone={TONE_CHIP[dungeonStatusTone(status)]} />
      </View>
    </View>
  );
}
