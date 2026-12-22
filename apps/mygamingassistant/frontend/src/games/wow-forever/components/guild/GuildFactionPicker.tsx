import { useId } from "react";
import { GUILD_CONTROL } from "@mygamingassistant/api-client/wow/data/guild/guildStyles";
import { LEADERBOARD_COPY } from "@mygamingassistant/api-client/wow/data/guild/leaderboardConfig";
import { factionOptionLabel } from "@mygamingassistant/api-client/wow/lib/guild/guildStandings";
import type { GuildFaction } from "@mygamingassistant/api-client/wow/types/guild/guildFaction";

interface GuildFactionPickerProps {
  /** Null while the factions load: the picker stays in place, disabled. */
  factions: readonly GuildFaction[] | null;
  /** The faction shown; null while loading. */
  value: number | null;
  onChange: (id: number) => void;
}

/** "Faction": the factions the guild's members have met, most members first. */
export default function GuildFactionPicker({ factions, value, onChange }: GuildFactionPickerProps) {
  const id = useId();
  return (
    <div className="space-y-1 text-sm">
      <label htmlFor={id} className="block font-medium">
        {LEADERBOARD_COPY.faction.label}
      </label>
      <select
        id={id}
        className={GUILD_CONTROL}
        value={value ?? ""}
        disabled={factions === null}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        {factions === null ? <option value="">{LEADERBOARD_COPY.faction.loadingFactions}</option> : null}
        {factions?.map((f) => (
          <option key={f.id} value={f.id}>
            {factionOptionLabel(f)}
          </option>
        ))}
      </select>
    </div>
  );
}
