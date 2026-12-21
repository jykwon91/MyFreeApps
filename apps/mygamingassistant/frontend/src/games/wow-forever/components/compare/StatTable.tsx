import { Plus, Trash2 } from "lucide-react";
import { Button, Select } from "@platform/ui";
import EditedMark from "@/games/wow-forever/components/compare/EditedMark";
import NumberField from "@/games/wow-forever/components/shared/NumberField";
import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { firstUnusedStat, presentStatKeys, removedStatKeys, renamedStat, statAmountText, statChoices, withoutStat } from "@mygamingassistant/api-client/wow/lib/compare/statEdits";
import { changedStatKeys } from "@mygamingassistant/api-client/wow/lib/itemNumbers";
import { STAT_LABELS, type StatKey, type StatValues } from "@mygamingassistant/api-client/wow/data/statKeys";

interface StatTableProps {
  itemName: string;
  stats: StatValues;
  /** The game-file stats, when the item was picked from them; changed rows get marked. */
  baseline: StatValues | null;
  onChange: (stats: StatValues) => void;
}

/** Editable list of an item's stats — fix anything the reader got wrong. */
export default function StatTable({ itemName, stats, baseline, onChange }: StatTableProps) {
  const keys = presentStatKeys(stats);
  const firstUnused = firstUnusedStat(stats);
  const changed = new Set(baseline ? changedStatKeys(stats, baseline) : []);
  const removed = baseline ? removedStatKeys(stats, changed) : [];

  function rename(from: StatKey, to: string) {
    const next = renamedStat(stats, from, to);
    if (next !== stats) onChange(next);
  }

  return (
    <div className="space-y-2">
      {keys.length === 0 ? <p className="text-sm text-muted-foreground">{COMPARE_COPY.noStats}</p> : null}
      <ul className="space-y-2">
        {keys.map((key) => (
          <li key={key} className="flex items-end gap-2">
            <label className="flex-1 min-w-0">
              <span className="sr-only">{COMPARE_COPY.statLabel}</span>
              <Select value={key} onChange={(e) => rename(key, e.target.value)} className="w-full min-h-[44px] bg-card">
                {statChoices(stats, key).map((k) => (
                  <option key={k} value={k}>
                    {STAT_LABELS[k]}
                  </option>
                ))}
              </Select>
            </label>
            <NumberField
              label={COMPARE_COPY.statAmountLabel(STAT_LABELS[key])}
              hideLabel
              step={0.1}
              value={stats[key] ?? null}
              onChange={(v) => onChange({ ...stats, [key]: v ?? 0 })}
              className="w-24 shrink-0"
            />
            <button
              type="button"
              onClick={() => onChange(withoutStat(stats, key))}
              aria-label={COMPARE_COPY.removeStat(STAT_LABELS[key], itemName)}
              className="p-2 rounded-md hover:bg-muted/40 min-h-[44px] min-w-[44px] flex items-center justify-center text-muted-foreground"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            {baseline && changed.has(key) ? (
              <span className="self-center shrink-0">
                <EditedMark gameFileValue={statAmountText(key, baseline[key])} />
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      {baseline && removed.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          {COMPARE_COPY.removedStats(removed.map((k) => statAmountText(k, baseline[k])).join(", "))}
        </p>
      ) : null}
      {firstUnused ? (
        <Button variant="secondary" size="sm" onClick={() => onChange({ ...stats, [firstUnused]: 0 })}>
          <Plus className="h-4 w-4 mr-1 inline" aria-hidden />
          {COMPARE_COPY.addStat}
        </Button>
      ) : null}
    </div>
  );
}
