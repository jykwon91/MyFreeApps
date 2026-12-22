import { LEADERBOARD_COPY } from "@mygamingassistant/api-client/wow/data/guild/leaderboardConfig";
import { factionOptionLabel } from "@mygamingassistant/api-client/wow/lib/guild/guildStandings";
import type { GuildFaction } from "@mygamingassistant/api-client/wow/types/guild/guildFaction";
import { PickerField } from "@platform/mobile";
import { useMemo } from "react";
import OptionPickerField from "../../shared/OptionPickerField";

interface GuildFactionPickerProps {
  /** Null while the factions load: the picker stays in place, disabled. */
  factions: readonly GuildFaction[] | null;
  /** The faction shown; null while loading. */
  value: number | null;
  onChange: (id: number) => void;
}

/** "Faction": the factions the guild's members have met, most members first, in a sheet. */
export default function GuildFactionPicker({ factions, value, onChange }: GuildFactionPickerProps) {
  const options = useMemo(() => (factions ?? []).map((faction) => ({ value: String(faction.id), label: factionOptionLabel(faction) })), [factions]);
  if (factions === null || value === null) return <PickerField disabled label={LEADERBOARD_COPY.faction.label} onPress={() => undefined} valueLabel={LEADERBOARD_COPY.faction.loadingFactions} />;
  return <OptionPickerField label={LEADERBOARD_COPY.faction.label} onChange={(id) => onChange(Number(id))} options={options} value={String(value)} />;
}
