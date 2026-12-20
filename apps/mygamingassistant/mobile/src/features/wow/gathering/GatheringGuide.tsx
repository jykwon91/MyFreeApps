import { GATHERING_GUIDES } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringGuides";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { GATHERING_KIND } from "@mygamingassistant/api-client/wow/types/gathering/gatheringKind";
import type { GatheringProfession } from "@mygamingassistant/api-client/wow/types/gathering/gatheringProfession";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GATHERING_TEST_IDS } from "../../../constants/wowGathering";
import { GatheringIconsContext } from "./gatheringIconsContext";
import MobGatheringGuide from "./MobGatheringGuide";
import NodeGatheringGuide from "./NodeGatheringGuide";

interface GatheringGuideProps {
  profession: GatheringProfession;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/**
 * A gathering profession's guide: from nodes on the ground or from mobs, as its kind says. It is sections only, for the
 * Professions screen to scroll. The icon map loads once here; until it has, each icon slot shows its glyph.
 */
export default function GatheringGuide({ profession, ...player }: GatheringGuideProps) {
  const { spacing } = useTheme();
  const icons = useWowIconFile();
  const guide = GATHERING_GUIDES[profession];
  return (
    <GatheringIconsContext.Provider value={icons.status === "ready" ? icons.data : null}>
      <View style={{ gap: spacing.lg }} testID={GATHERING_TEST_IDS.guide}>
        {guide.kind === GATHERING_KIND.nodes ? <NodeGatheringGuide guide={guide} key={profession} profession={profession} {...player} /> : null}
        {guide.kind === GATHERING_KIND.mobs ? <MobGatheringGuide guide={guide} key={profession} profession={profession} {...player} /> : null}
      </View>
    </GatheringIconsContext.Provider>
  );
}
