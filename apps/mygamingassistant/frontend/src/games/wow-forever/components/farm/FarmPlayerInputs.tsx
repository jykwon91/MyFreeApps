import UseCharacterReset from "@/games/wow-forever/components/character/UseCharacterReset";
import NumberField from "@/games/wow-forever/components/shared/NumberField";
import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import { FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { levelCap, playerLevel } from "@mygamingassistant/api-client/wow/data/levelCap";
import { PLAYER_FACTION_OPTIONS } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import { useCharacterReset } from "@mygamingassistant/api-client/wow/hooks/useCharacterReset";
import type { PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";

interface FarmPlayerInputsProps {
  player: PlayerSettings;
  onChange: (patch: Partial<PlayerSettings>) => void;
  fitsOnly: boolean;
  onFitsOnly: (next: boolean) => void;
}

/** Whose vendors and which levels the page is for. */
export default function FarmPlayerInputs({ player, onChange, fitsOnly, onFitsOnly }: FarmPlayerInputsProps) {
  const characterDefault = useCharacterReset();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-3">
        <SegmentedToggle label="Faction" options={PLAYER_FACTION_OPTIONS} value={player.faction} onChange={(faction) => onChange({ faction })} />
        <NumberField
          label="Your level"
          value={player.level}
          min={1}
          max={levelCap()}
          onChange={(level) => onChange({ level: playerLevel(level) })}
          className="flex w-28 flex-col gap-1"
        />
        <UseCharacterReset state={characterDefault} />
      </div>
      {player.level === null ? (
        <p className="text-xs text-muted-foreground">{FARM_TEXT.levelHint}</p>
      ) : (
        <label className="inline-flex min-h-[44px] items-center gap-2 text-sm sm:min-h-[32px]">
          <input type="checkbox" className="h-5 w-5" checked={fitsOnly} onChange={(e) => onFitsOnly(e.target.checked)} />
          {FARM_TEXT.fitsLevel}
        </label>
      )}
    </div>
  );
}
