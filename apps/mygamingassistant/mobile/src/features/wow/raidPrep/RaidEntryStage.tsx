import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { levelText } from "@mygamingassistant/api-client/wow/lib/raidPrep/levelText";
import type { RaidPrepData } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepData";
import type { RaidPrepRaid } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepRaid";
import { useTheme } from "@platform/mobile";
import { useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { RAID_PREP_TEST_IDS } from "../../../constants/wowRaidPrep";
import GearLevelField from "../shared/GearLevelField";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import TextLink from "../shared/TextLink";
import RaidFactLine from "./RaidFactLine";

interface RaidEntryStageProps {
  raid: RaidPrepRaid;
  prep: RaidPrepData;
  level: number | null;
  onLevel: (level: number | null) => void;
  /** The attunement quests (Onyxia's Lair); nothing for a raid with none. */
  attunement?: ReactNode;
}

/** Getting in: what the raid is and where, what it asks for, and the player's level against it. */
export default function RaidEntryStage({ raid, prep, level, onLevel, attunement = null }: RaidEntryStageProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isListOpen, setIsListOpen] = useState(false);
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
      <GearLevelField label={RAID_PREP_COPY.yourLevel} level={level} onLevel={onLevel} />
      <Text style={body} testID={RAID_PREP_TEST_IDS.level}>
        {levelText(level)}
      </Text>
      {attunement}
    </View>
  );
}
