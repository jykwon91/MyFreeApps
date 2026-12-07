import UseCharacterReset from "@/games/wow-forever/components/character/UseCharacterReset";
import { useCharacterReset } from "@mygamingassistant/api-client/wow/hooks/useCharacterReset";
import { useMemo } from "react";
import RareFiltersBar from "@/games/wow-forever/components/rares/RareFiltersBar";
import RareMacroPanel from "@/games/wow-forever/components/rares/RareMacroPanel";
import RareRow from "@/games/wow-forever/components/rares/RareRow";
import { useClearChecklist } from "@/games/wow-forever/hooks/useClearChecklist";
import { RARES_CHECKLIST_STORAGE_KEY, RARES_EMPTY } from "@mygamingassistant/api-client/wow/data/rares/raresConfig";
import { RARES_LIST_COPY } from "@mygamingassistant/api-client/wow/data/rares/raresCopy";
import { useChecklist } from "@mygamingassistant/api-client/wow/hooks/useChecklist";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useRareFilters } from "@mygamingassistant/api-client/wow/hooks/useRareFilters";
import { checkedCount } from "@mygamingassistant/api-client/wow/lib/checklists/checkedCount";
import { filterRares } from "@mygamingassistant/api-client/wow/lib/rares/filterRares";
import type { RaresData } from "@mygamingassistant/api-client/wow/types/rares/raresData";

/** The loaded list: filters, the macro, a count with the checklist's reset, then the rares. */
export default function RaresList({ data }: { data: RaresData }) {
  const { filters, update, reset } = useRareFilters();
  const [player, updatePlayer] = usePlayerSettings();
  const characterDefault = useCharacterReset();
  const ids = useMemo(() => data.rares.map((r) => String(r.id)), [data.rares]);
  const checklist = useChecklist(RARES_CHECKLIST_STORAGE_KEY);
  const clearSeen = useClearChecklist(checklist, ids, RARES_LIST_COPY.cleared);
  const shown = useMemo(() => filterRares(data.rares, filters, player.level), [data.rares, filters, player.level]);
  const seenCount = checkedCount(ids, checklist.checked);

  return (
    <div className="space-y-4">
      <UseCharacterReset state={characterDefault} />
      <RareFiltersBar
        zones={data.zones}
        filters={filters}
        onChange={update}
        onReset={reset}
        level={player.level}
        onLevelChange={(level) => updatePlayer({ level })}
      />
      <RareMacroPanel rares={shown} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground" role="status" data-testid="rares-count">
          {RARES_LIST_COPY.count(shown.length, seenCount)}
        </p>
        {seenCount > 0 ? (
          <button
            type="button"
            onClick={clearSeen}
            className="rounded-md border px-3 text-sm min-h-[44px] sm:min-h-[32px] hover:bg-muted/40"
          >
            {RARES_LIST_COPY.clear}
          </button>
        ) : null}
      </div>
      {shown.length > 0 ? (
        <ul className="space-y-3">
          {shown.map((rare) => (
            <RareRow
              key={rare.id}
              rare={rare}
              seen={checklist.checked.has(String(rare.id))}
              onToggleSeen={() => checklist.toggle(String(rare.id))}
            />
          ))}
        </ul>
      ) : (
        <div className="rounded-xl border bg-card p-4 text-sm" data-testid="rares-empty">
          <p>{RARES_EMPTY.filtered}</p>
          <button type="button" onClick={reset} className="mt-2 rounded-md border px-3 min-h-[44px] hover:bg-muted/40">
            {RARES_LIST_COPY.resetFilters}
          </button>
        </div>
      )}
    </div>
  );
}
