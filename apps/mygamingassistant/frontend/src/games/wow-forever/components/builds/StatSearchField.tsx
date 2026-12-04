import { Select } from "@platform/ui";
import { STAT_KEYS, STAT_LABELS } from "@mygamingassistant/api-client/wow/data/statKeys";
import type { SearchStat } from "@mygamingassistant/api-client/wow/lib/builds/statSearchWeights";
import { parseSearchStat } from "@mygamingassistant/api-client/wow/lib/builds/parseSearchStat";

/** Which stat "By stat" ranks. */
export default function StatSearchField({ value, onChange }: { value: SearchStat; onChange: (stat: SearchStat) => void }) {
  return (
    <label className="flex flex-col gap-1 max-w-xs">
      <span className="text-xs font-medium text-muted-foreground">Stat</span>
      <Select value={value} onChange={(e) => onChange(parseSearchStat(e.target.value))} className="min-h-[44px] bg-card">
        <option value="armor">Armor</option>
        {STAT_KEYS.map((key) => (
          <option key={key} value={key}>
            {STAT_LABELS[key]}
          </option>
        ))}
      </Select>
    </label>
  );
}
