import GatheringGuideLayout from "@/games/wow-forever/components/gathering/GatheringGuideLayout";
import SkinningLeatherTable from "@/games/wow-forever/components/gathering/SkinningLeatherTable";
import SkinningNowResults from "@/games/wow-forever/components/gathering/SkinningNowResults";
import { loadSkinningData } from "@mygamingassistant/api-client/wow/gathering/loadSkinningData";
import { skinBand } from "@mygamingassistant/api-client/wow/gathering/skinBand";
import { useCraftingSkill } from "@mygamingassistant/api-client/wow/hooks/useCraftingSkill";
import { useGatheringLoad } from "@mygamingassistant/api-client/wow/hooks/useGatheringLoad";
import type { GatheringProfession } from "@mygamingassistant/api-client/wow/types/gathering/gatheringProfession";
import type { MobGatheringGuide } from "@mygamingassistant/api-client/wow/types/gathering/mobGatheringGuide";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface MobGatheringGuideViewProps {
  profession: GatheringProfession;
  guide: MobGatheringGuide;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/** Skinning: the mob levels your skill and level reach, the zones those mobs are in, then leather by mob level. */
export default function MobGatheringGuideView({ profession, guide, faction, zoneId, level }: MobGatheringGuideViewProps) {
  const state = useGatheringLoad(guide, loadSkinningData);
  const [skill, setSkill, characterDefault] = useCraftingSkill(profession);
  const band = skinBand(skill, level);
  return (
    <GatheringGuideLayout
      guide={guide}
      state={state}
      skill={skill}
      onSkillChange={setSkill}
      characterDefault={characterDefault}
      faction={faction}
      zoneId={zoneId}
      renderNow={(data) => <SkinningNowResults data={data} band={band} faction={faction} />}
      renderReference={(data) => <SkinningLeatherTable leather={data.leather} band={band} />}
    />
  );
}
