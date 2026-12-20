import { goldLinkText } from "@mygamingassistant/api-client/wow/gathering/goldLinkText";
import { gatherNow } from "@mygamingassistant/api-client/wow/gathering/gatherNow";
import { loadGatheringData } from "@mygamingassistant/api-client/wow/gathering/loadGatheringData";
import { rankZones } from "@mygamingassistant/api-client/wow/gathering/rankZones";
import { useCraftingSkill } from "@mygamingassistant/api-client/wow/hooks/useCraftingSkill";
import { useGatheringLoad } from "@mygamingassistant/api-client/wow/hooks/useGatheringLoad";
import { hrefWithSkill } from "@mygamingassistant/api-client/wow/lib/professions/skillHref";
import type { GatheringProfession } from "@mygamingassistant/api-client/wow/types/gathering/gatheringProfession";
import type { NodeGatheringGuide as NodeGuide } from "@mygamingassistant/api-client/wow/types/gathering/nodeGatheringGuide";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { View } from "react-native";
import { useTheme } from "@platform/mobile";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import GatheringBandRoute from "./GatheringBandRoute";
import GatheringCrafts from "./GatheringCrafts";
import GatheringLayout from "./GatheringLayout";
import GatheringNodeTable from "./GatheringNodeTable";
import GatheringNowCard from "./GatheringNowCard";
import GatheringZoneList from "./GatheringZoneList";

interface NodeGatheringGuideProps {
  profession: GatheringProfession;
  guide: NodeGuide;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/** Mining and Herbalism: the nodes worth skill now, the zones they spawn in, the route by skill band, then the node table and crafts. */
export default function NodeGatheringGuide({ profession, guide, faction, zoneId, level }: NodeGatheringGuideProps) {
  const { spacing } = useTheme();
  const state = useGatheringLoad(guide, loadGatheringData);
  const [skill, setSkill, characterDefault] = useCraftingSkill(profession);
  return (
    <GatheringLayout
      characterDefault={characterDefault}
      faction={faction}
      guide={guide}
      onSkillChange={setSkill}
      renderNow={(data) => (
        <View style={{ gap: spacing.md }}>
          <GatheringNowCard now={gatherNow(data.nodes, skill)} verb={guide.verb} />
          <GatheringZoneList zones={rankZones({ nodes: data.nodes, skill, faction, level, zoneById: data.zoneById })} />
          {guide.goldHref ? <WowLink href={hrefWithSkill(guide.goldHref, skill)}>{(open) => <TextLink label={goldLinkText(guide.nodeLabel)} onPress={open} />}</WowLink> : null}
        </View>
      )}
      renderReference={(data) => (
        <View style={{ gap: spacing.md }}>
          <GatheringNodeTable nodeLabel={guide.nodeLabel} nodes={data.nodes} skill={skill} />
          {guide.crafts && data.crafts ? <GatheringCrafts crafts={guide.crafts} file={data.crafts} /> : null}
        </View>
      )}
      renderRoute={(data) => <GatheringBandRoute data={data} faction={faction} guide={guide} level={level} skill={skill} zoneId={zoneId} />}
      skill={skill}
      state={state}
      zoneId={zoneId}
    />
  );
}
