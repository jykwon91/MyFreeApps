import { PLAYER_SETTINGS_COPY } from "@mygamingassistant/api-client/wow/data/character/playerSettingsCopy";
import { levelCap, playerLevel } from "@mygamingassistant/api-client/wow/data/levelCap";
import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { levelText } from "@mygamingassistant/api-client/wow/lib/raidPrep/levelText";
import type { RaidPrepData } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepData";
import type { RaidPrepRaid } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepRaid";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import NumberField from "../../../components/NumberField";
import { RAID_PREP_TEST_IDS } from "../../../constants/wowRaidPrep";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import TextLink from "../shared/TextLink";
import RaidFactLine from "./RaidFactLine";

interface RaidEntryStageProps {
  raid: RaidPrepRaid;
  prep: RaidPrepData;
  level: number | null;
  onLevel: (level: number | null) => void;
}

/** Getting in: what the raid is and where, what it asks for, and the player's level against it. */
export default function RaidEntryStage({ raid, prep, level, onLevel }: RaidEntryStageProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isListOpen, setIsListOpen] = useState(false);
  const cap = levelCap();
  const body = { fontSize: fontSize.md, color: colors.foreground };
  return (
    <View style={{ gap: spacing.md }}>
      <RaidFactLine fact={raid.summary} />
      <RaidFactLine fact={raid.entrance} />
      <RaidFactLine fact={raid.entry} />
      {raid.key === "hyjal_summit" ? (
        <View>
          <TextLink isExpanded={isListOpen} label={RAID_PREP_COPY.bossesInOrder(prep.hyjalBosses.length)} onPress={() => setIsListOpen(!isListOpen)} />
          {isListOpen ? (
            <View style={{ gap: spacing.xs }}>
              <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{prep.hyjalBosses.join(", ")}</Text>
              <ProvenanceBadge {...RAID_PREP_PROOF.client} />
            </View>
          ) : null}
        </View>
      ) : null}
      {raid.key === "barrow_deeps" ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{RAID_PREP_COPY.bossesNotPublished}</Text>
          <ProvenanceBadge {...RAID_PREP_PROOF.notAnnounced} />
        </View>
      ) : null}
      <NumberField
        commitOn="end"
        hint={PLAYER_SETTINGS_COPY.levelHint(cap)}
        invalidMessage={PLAYER_SETTINGS_COPY.levelInvalid(cap)}
        label={RAID_PREP_COPY.yourLevel}
        max={cap}
        min={1}
        onChange={(next) => onLevel(next === null ? null : playerLevel(next))}
        value={level}
      />
      <Text style={body} testID={RAID_PREP_TEST_IDS.level}>
        {levelText(level)}
      </Text>
    </View>
  );
}
