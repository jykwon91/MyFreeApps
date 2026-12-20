import { leatherForBand } from "@mygamingassistant/api-client/wow/gathering/leatherForBand";
import { loadSkinningData } from "@mygamingassistant/api-client/wow/gathering/loadSkinningData";
import { rankSkinningZones } from "@mygamingassistant/api-client/wow/gathering/rankSkinningZones";
import { skinBand } from "@mygamingassistant/api-client/wow/gathering/skinBand";
import { useCraftingSkill } from "@mygamingassistant/api-client/wow/hooks/useCraftingSkill";
import { useGatheringLoad } from "@mygamingassistant/api-client/wow/hooks/useGatheringLoad";
import type { GatheringProfession } from "@mygamingassistant/api-client/wow/types/gathering/gatheringProfession";
import type { MobGatheringGuide as MobGuide } from "@mygamingassistant/api-client/wow/types/gathering/mobGatheringGuide";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import GatheringLayout from "./GatheringLayout";
import SkinBandCard from "./SkinBandCard";
import SkinningLeatherTable from "./SkinningLeatherTable";
import SkinningZoneList from "./SkinningZoneList";

interface MobGatheringGuideProps {
  profession: GatheringProfession;
  guide: MobGuide;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/** Skinning: the beast levels your skill and level reach, the zones those beasts are in, then leather by beast level. */
export default function MobGatheringGuide({ profession, guide, faction, zoneId, level }: MobGatheringGuideProps) {
  const { spacing } = useTheme();
  const state = useGatheringLoad(guide, loadSkinningData);
  const [skill, setSkill, characterDefault] = useCraftingSkill(profession);
  const band = skinBand(skill, level);
  return (
    <GatheringLayout
      characterDefault={characterDefault}
      faction={faction}
      guide={guide}
      onSkillChange={setSkill}
      renderNow={(data) => (
        <View style={{ gap: spacing.md }}>
          <SkinBandCard band={band} leathers={leatherForBand(data.leather, band)} />
          <SkinningZoneList zones={rankSkinningZones({ mobs: data.mobs, band, faction, zoneById: data.zoneById })} />
        </View>
      )}
      renderReference={(data) => <SkinningLeatherTable band={band} leather={data.leather} />}
      skill={skill}
      state={state}
      zoneId={zoneId}
    />
  );
}
