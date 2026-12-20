import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { herbGoldVerdictLine, herbSharedZoneLine } from "@mygamingassistant/api-client/wow/data/gold/herbGoldCopy";
import { herbGoldSummary, herbSharedZones } from "@mygamingassistant/api-client/wow/gold/herbGold";
import type { HerbGoldRow } from "@mygamingassistant/api-client/wow/types/gold/herbGoldRow";

/** Over the herb list: which herbs to look for and which to skip, and where one trip picks several. Nothing without prices. */
export default function GoldHerbVerdictSummary({ rows }: { rows: readonly HerbGoldRow[] }) {
  const line = herbGoldVerdictLine(herbGoldSummary(rows));
  if (line === null) return null;
  const shared = herbSharedZones(rows);
  return (
    <div className="rounded-xl border bg-card p-4 space-y-1 text-sm" data-testid="herb-verdict-summary">
      <p className="font-medium">{line}</p>
      {shared.length > 0 && (
        <div className="text-muted-foreground">
          <p>{GOLD_COPY.herbs.sharedHeading}</p>
          <ul className="list-disc pl-5">
            {shared.map((z) => (
              <li key={z.zoneId}>{herbSharedZoneLine(z)}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
