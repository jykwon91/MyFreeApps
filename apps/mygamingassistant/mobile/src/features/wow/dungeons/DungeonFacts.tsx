import { entryText, groupSizeText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeDungeon";
import type { Dungeon } from "@mygamingassistant/api-client/wow/types/dungeons/dungeon";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { instanceLevelText } from "@mygamingassistant/api-client/wow/worldMap/levels";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { DUNGEONS_MESSAGES } from "../../../constants/wowDungeons";
import SectionCard from "../shared/SectionCard";
import DungeonFactRow from "./DungeonFactRow";

/** "When can I do it?": the dungeon's level, the level its door lets you in at, group size and keys, each with its source tag. */
export default function DungeonFacts({ dungeon }: { dungeon: Dungeon }) {
  const { spacing } = useTheme();
  return (
    <SectionCard title={DUNGEONS_MESSAGES.when}>
      <View style={{ gap: spacing.md }}>
        <DungeonFactRow label={DUNGEONS_MESSAGES.recommendedLevel} provenance={PROVENANCE.client} value={instanceLevelText(dungeon)} />
        {dungeon.requiredLevel !== null ? (
          <DungeonFactRow label={DUNGEONS_MESSAGES.lowestLevel} provenance={PROVENANCE.classic} value={DUNGEONS_MESSAGES.levelText(dungeon.requiredLevel)} />
        ) : (
          <DungeonFactRow label={DUNGEONS_MESSAGES.lowestLevel} value={DUNGEONS_MESSAGES.notKnown} />
        )}
        {dungeon.maxPlayers !== null ? <DungeonFactRow label={DUNGEONS_MESSAGES.groupSize} provenance={PROVENANCE.client} value={groupSizeText(dungeon.maxPlayers)} /> : null}
        {dungeon.entryRequirements !== null ? (
          <DungeonFactRow label={DUNGEONS_MESSAGES.key} provenance={PROVENANCE.classic} value={entryText(dungeon.entryRequirements)} />
        ) : (
          <DungeonFactRow label={DUNGEONS_MESSAGES.key} value={DUNGEONS_MESSAGES.notKnown} />
        )}
        {dungeon.lockedDoorKeys.length > 0 ? <DungeonFactRow label={DUNGEONS_MESSAGES.lockedDoors} provenance={PROVENANCE.classic} value={dungeon.lockedDoorKeys.join(", ")} /> : null}
      </View>
    </SectionCard>
  );
}
