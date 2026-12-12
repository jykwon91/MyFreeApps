import GatheringBandRoute from "@/games/wow-forever/components/gathering/GatheringBandRoute";
import GatheringGuideLayout from "@/games/wow-forever/components/gathering/GatheringGuideLayout";
import GatheringNowResults from "@/games/wow-forever/components/gathering/GatheringNowResults";
import GatheringReference from "@/games/wow-forever/components/gathering/GatheringReference";
import { loadGatheringData } from "@mygamingassistant/api-client/wow/gathering/loadGatheringData";
import { useCraftingSkill } from "@mygamingassistant/api-client/wow/hooks/useCraftingSkill";
import { useGatheringLoad } from "@mygamingassistant/api-client/wow/hooks/useGatheringLoad";
import type { GatheringProfession } from "@mygamingassistant/api-client/wow/types/gathering/gatheringProfession";
import type { NodeGatheringGuide } from "@mygamingassistant/api-client/wow/types/gathering/nodeGatheringGuide";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface NodeGatheringGuideViewProps {
  profession: GatheringProfession;
  guide: NodeGatheringGuide;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/** Mining, Herbalism: the nodes worth skill now, the zones they spawn in, then the node table and crafts. */
export default function NodeGatheringGuideView({ profession, guide, faction, zoneId, level }: NodeGatheringGuideViewProps) {
  const state = useGatheringLoad(guide, loadGatheringData);
  const [skill, setSkill, characterDefault] = useCraftingSkill(profession);
  return (
    <GatheringGuideLayout
      guide={guide}
      state={state}
      skill={skill}
      onSkillChange={setSkill}
      characterDefault={characterDefault}
      faction={faction}
      zoneId={zoneId}
      renderNow={(data) => <GatheringNowResults guide={guide} data={data} skill={skill} faction={faction} level={level} />}
      renderRoute={(data) => <GatheringBandRoute guide={guide} data={data} skill={skill} faction={faction} level={level} />}
      renderReference={(data) => <GatheringReference guide={guide} data={data} skill={skill} />}
    />
  );
}
