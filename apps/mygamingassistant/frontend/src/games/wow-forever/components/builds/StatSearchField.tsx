import { Select } from "@platform/ui";
import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import { SEARCH_STAT_OPTIONS } from "@mygamingassistant/api-client/wow/data/builds/searchStatOptions";
import type { SearchStat } from "@mygamingassistant/api-client/wow/lib/builds/statSearchWeights";
import { parseSearchStat } from "@mygamingassistant/api-client/wow/lib/builds/parseSearchStat";

/** Which stat "By stat" ranks. */
export default function StatSearchField({ value, onChange }: { value: SearchStat; onChange: (stat: SearchStat) => void }) {
  return (
    <label className="flex flex-col gap-1 max-w-xs">
      <span className="text-xs font-medium text-muted-foreground">{BUILDS_COPY.statLabel}</span>
      <Select value={value} onChange={(e) => onChange(parseSearchStat(e.target.value))} className="min-h-[44px] bg-card">
        {SEARCH_STAT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </label>
  );
}
