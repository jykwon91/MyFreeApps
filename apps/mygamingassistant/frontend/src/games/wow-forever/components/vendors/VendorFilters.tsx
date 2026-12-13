import UseCharacterReset from "@/games/wow-forever/components/character/UseCharacterReset";
import ClassSelect from "@/games/wow-forever/components/shared/ClassSelect";
import LevelCapNote from "@/games/wow-forever/components/shared/LevelCapNote";
import NumberField from "@/games/wow-forever/components/shared/NumberField";
import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { levelCap, playerLevel } from "@mygamingassistant/api-client/wow/data/levelCap";
import { PLAYER_FACTION_OPTIONS } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import { VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import type { CharacterDefaultState } from "@mygamingassistant/api-client/wow/types/character/characterDefaultState";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface VendorFiltersProps {
  classId: WowClassId;
  faction: PlayerFaction;
  level: number | null;
  showAll: boolean;
  /** "Use <name>'s", when a value was typed over the selected character's own. */
  characterDefault: CharacterDefaultState | null;
  onClassChange: (classId: WowClassId) => void;
  onFactionChange: (faction: PlayerFaction) => void;
  onLevelChange: (level: number | null) => void;
  onShowAllChange: (showAll: boolean) => void;
}

/** Who you are (your saved class, side and level) and whether to list the weaker items too. */
export default function VendorFilters({
  classId,
  faction,
  level,
  showAll,
  characterDefault,
  onClassChange,
  onFactionChange,
  onLevelChange,
  onShowAllChange,
}: VendorFiltersProps) {
  return (
    <div className="space-y-3 rounded-xl border bg-card p-3 sm:p-4" data-testid="vendor-filters">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground">Your class</span>
          <ClassSelect value={classId} onChange={onClassChange} />
        </label>
        <div className="space-y-1">
          <NumberField label={VENDOR_TEXT.level} value={level} min={1} max={levelCap()} onChange={(v) => onLevelChange(playerLevel(v))} />
          <LevelCapNote />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground">Your side</span>
          <SegmentedToggle label="Your side" options={PLAYER_FACTION_OPTIONS} value={faction} onChange={onFactionChange} className="self-start" />
        </div>
      </div>
      <UseCharacterReset state={characterDefault} />
      <label className="flex min-h-[44px] items-center gap-3 text-sm">
        <input type="checkbox" checked={showAll} onChange={(e) => onShowAllChange(e.target.checked)} className="h-5 w-5" />
        {VENDOR_TEXT.showAll}
      </label>
    </div>
  );
}
