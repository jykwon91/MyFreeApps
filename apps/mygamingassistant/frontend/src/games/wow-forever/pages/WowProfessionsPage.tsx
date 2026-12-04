import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import ProfessionGuideView from "@/games/wow-forever/components/professions/ProfessionGuideView";
import GuideSectionNav from "@/games/wow-forever/components/shared/GuideSectionNav";
import ProfessionsAddonCard from "@/games/wow-forever/components/professionsAddon/ProfessionsAddonCard";
import ProfessionPicker from "@/games/wow-forever/components/professions/ProfessionPicker";
import LevelCapNote from "@/games/wow-forever/components/shared/LevelCapNote";
import NumberField from "@/games/wow-forever/components/shared/NumberField";
import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { PROFESSIONS_DATA_STATUS } from "@mygamingassistant/api-client/wow/data/professions/professionsStatus";
import { levelCap, playerLevel } from "@mygamingassistant/api-client/wow/data/levelCap";
import UseCharacterReset from "@/games/wow-forever/components/character/UseCharacterReset";
import { useCharacterReset } from "@mygamingassistant/api-client/wow/hooks/useCharacterReset";
import { useSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/useSelectedCharacter";
import { characterGuideProfessions } from "@mygamingassistant/api-client/wow/lib/character/characterGuideProfessions";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { PROFESSION_PARAM, type GuideProfession } from "@mygamingassistant/api-client/wow/data/professions/professionPicker";
import { parseGuideProfession } from "@mygamingassistant/api-client/wow/lib/guideProfession";
import { guideSections } from "@mygamingassistant/api-client/wow/lib/professions/guideSections";
import { PLAYER_FACTION_OPTIONS } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";


/** /wow-forever/professions — how to train each profession and the fastest route to 300. */
export default function WowProfessionsPage() {
  const [params, setParams] = useSearchParams();
  const { character } = useSelectedCharacter();
  const mine = useMemo(() => (character ? characterGuideProfessions(character) : []), [character]);
  const profession = parseGuideProfession(params.get(PROFESSION_PARAM), mine[0]);
  const [player, updatePlayer] = usePlayerSettings();
  const characterDefault = useCharacterReset();

  function selectProfession(next: GuideProfession) {
    setParams({ [PROFESSION_PARAM]: next }, { replace: true });
  }

  return (
    <div className="p-4 sm:p-8 space-y-8 max-w-4xl">
      <WowPageHeader
        title="Professions"
        subtitle={`${PROFESSIONS_DATA_STATUS.summary} · checked ${PROFESSIONS_DATA_STATUS.checkedOn}`}
        backTo="/wow-forever"
        backLabel="Back to WoW Forever"
      />
      <div className="space-y-3">
        <ProfessionPicker value={profession} onChange={selectProfession} mine={mine} />
        <div className="flex flex-wrap gap-3">
          <SegmentedToggle
            label="Faction"
            options={PLAYER_FACTION_OPTIONS}
            value={player.faction}
            onChange={(faction) => updatePlayer({ faction })}
          />
          <NumberField
            label="Your level"
            value={player.level}
            min={1}
            max={levelCap()}
            onChange={(level) => updatePlayer({ level: playerLevel(level) })}
            className="flex flex-col gap-1 w-32"
          />
        </div>
        <LevelCapNote />
        <UseCharacterReset state={characterDefault} />
        <GuideSectionNav sections={guideSections(profession)} />
      </div>

      <ProfessionGuideView profession={profession} faction={player.faction} zoneId={player.zoneId} level={player.level} position={player.position} />
      <ProfessionsAddonCard />
    </div>
  );
}
