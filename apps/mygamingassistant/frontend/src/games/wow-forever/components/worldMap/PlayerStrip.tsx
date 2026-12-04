import UseCharacterReset from "@/games/wow-forever/components/character/UseCharacterReset";
import { useCharacterReset } from "@mygamingassistant/api-client/wow/hooks/useCharacterReset";
import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import WhereAreYou from "@/games/wow-forever/components/worldMap/WhereAreYou";
import ZoneSelect from "@/games/wow-forever/components/worldMap/ZoneSelect";
import LevelCapNote from "@/games/wow-forever/components/shared/LevelCapNote";
import { levelCap, playerLevel } from "@mygamingassistant/api-client/wow/data/levelCap";
import type { PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { FACTION, type PlayerFaction, type WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { Place } from "@mygamingassistant/api-client/wow/worldMap/places";
import { PLAYER_FACTION_OPTIONS } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import ClassSelect from "@/games/wow-forever/components/shared/ClassSelect";

interface PlayerStripProps {
  data: WorldMapData;
  settings: PlayerSettings;
  places: readonly Place[];
  onChange: (patch: Partial<PlayerSettings>) => void;
}

function parseLevel(raw: string): number | null {
  return playerLevel(Number.parseInt(raw, 10));
}

/** "You": where you are (a place or coordinates), then faction -> class -> zone (+ level). */
export default function PlayerStrip({ data, settings, places, onChange }: PlayerStripProps) {
  const characterDefault = useCharacterReset();
  function changeFaction(faction: PlayerFaction) {
    const zone = settings.zoneId === null ? undefined : data.zoneById.get(settings.zoneId);
    // Standing in the other faction's capital makes no sense — pick a new zone.
    const enemyCapital = zone?.faction !== undefined && zone.faction !== faction && zone.faction !== FACTION.neutral;
    onChange(enemyCapital ? { faction, zoneId: null } : { faction });
  }

  return (
    <section aria-labelledby="wm-you" className="rounded-xl border bg-card p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="wm-you" className="text-lg font-semibold">
          You
        </h2>
        <UseCharacterReset state={characterDefault} />
      </div>
      <WhereAreYou
        data={data}
        places={places}
        zoneId={settings.zoneId}
        position={settings.position}
        onSet={(zoneId, position) => onChange({ zoneId, position })}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="space-y-1">
          <span className="text-sm font-medium">Faction</span>
          <div>
            <SegmentedToggle label="Faction" options={PLAYER_FACTION_OPTIONS} value={settings.faction} onChange={changeFaction} />
          </div>
        </div>
        <div className="space-y-1">
          <label htmlFor="wm-class" className="block text-sm font-medium">
            Class
          </label>
          <ClassSelect id="wm-class" value={settings.classId} onChange={(classId) => onChange({ classId })} />
        </div>
        <div className="space-y-1">
          <label htmlFor="wm-zone" className="block text-sm font-medium">
            Zone
          </label>
          <ZoneSelect
            id="wm-zone"
            data={data}
            faction={settings.faction}
            value={settings.zoneId}
            onChange={(zoneId) => onChange({ zoneId })}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="wm-level" className="block text-sm font-medium">
            Level <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <input
            id="wm-level"
            type="number"
            inputMode="numeric"
            min={1}
            max={levelCap()}
            value={settings.level ?? ""}
            onChange={(e) => onChange({ level: parseLevel(e.target.value) })}
            className="w-full rounded-md border bg-card px-3 text-sm min-h-[44px]"
          />
          <LevelCapNote />
        </div>
      </div>
    </section>
  );
}
