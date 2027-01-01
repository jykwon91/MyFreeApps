import { Select } from "@platform/ui";
import LevelCapNote from "@/games/wow-forever/components/shared/LevelCapNote";
import NumberField from "@/games/wow-forever/components/shared/NumberField";
import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import { findClass } from "@mygamingassistant/api-client/wow/data/classes";
import { levelCap, playerLevel } from "@mygamingassistant/api-client/wow/data/levelCap";
import { PLAYER_FACTION_OPTIONS } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";
import ClassSelect from "@/games/wow-forever/components/shared/ClassSelect";
import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";

interface GearSettingsBarProps {
  settings: GearSettings;
  onChange: (patch: Partial<GearSettings>) => void;
  /** Pre-raid pages fix the level at 60 and leave PvP gear out: no controls for either. */
  preRaid?: boolean;
}

const FIELD_LABEL = "text-xs font-medium text-muted-foreground";

/** Class, spec, level and faction (seeded from the World Map's saved player), plus the PvP switch. */
export default function GearSettingsBar({ settings, onChange, preRaid = false }: GearSettingsBarProps) {
  const specs = findClass(settings.classId)?.specs ?? [];
  return (
    <div className="rounded-xl border bg-card p-4 space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <label className="flex flex-col gap-1">
          <span className={FIELD_LABEL}>{GEAR_COPY.classLabel}</span>
          <ClassSelect value={settings.classId} onChange={(classId) => onChange({ classId })} />
        </label>
        <label className="flex flex-col gap-1">
          <span className={FIELD_LABEL}>{GEAR_COPY.specLabel}</span>
          <Select value={settings.specId} onChange={(e) => onChange({ specId: e.target.value })} className="min-h-[44px] bg-card">
            {specs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </label>
        {!preRaid ? (
          <div className="space-y-1">
            <NumberField
              label={GEAR_COPY.levelLabel}
              value={settings.level}
              min={1}
              max={levelCap()}
              onChange={(level) => onChange({ level: playerLevel(level) })}
            />
            <LevelCapNote />
          </div>
        ) : null}
        <div className="flex flex-col gap-1">
          <span className={FIELD_LABEL}>{GEAR_COPY.factionLabel}</span>
          <SegmentedToggle
            label={GEAR_COPY.factionLabel}
            options={PLAYER_FACTION_OPTIONS}
            value={settings.faction}
            onChange={(faction) => onChange({ faction })}
            className="self-start"
          />
        </div>
      </div>
      {!preRaid ? (
        <label className="flex items-center gap-3 text-sm min-h-[44px] sm:min-h-0 self-start">
          <input
            type="checkbox"
            checked={settings.includePvp}
            onChange={(e) => onChange({ includePvp: e.target.checked })}
            className="h-5 w-5"
          />
          {GEAR_COPY.includePvp}
        </label>
      ) : null}
    </div>
  );
}
