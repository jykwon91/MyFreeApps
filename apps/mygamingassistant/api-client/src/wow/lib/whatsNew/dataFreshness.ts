import datasetProvenance from "../../data/provenance/datasetProvenance.json";
import { DATA_FRESHNESS_COPY } from "../../data/whatsNew/dataFreshnessCopy";
import type { DataFreshness } from "../../types/whatsNew/dataFreshness";
import type { DataRefreshRecord } from "../../types/whatsNew/dataRefreshRecord";
import { formatUtcDay } from "../formatUtcDay";

/** The dataset whose item facts `scripts.wow_verify` compares with Blizzard's item API. */
const CHECKED_ITEMS_DATASET = "items/items.json";

const DAY = { month: "short", day: "numeric", year: "numeric" } as const;

interface ItemCheck {
  apiBuild: string;
  verifiedOn: string;
}

/** A build's four numbers, so "71346" is newer than "71037" and "1.60.2.1" newer than "1.60.1.99999". */
function buildParts(build: string): number[] {
  return build.split(".").map((part) => Number.parseInt(part, 10));
}

function isNewer(candidate: string, than: string): boolean {
  const a = buildParts(candidate);
  const b = buildParts(than);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}

function itemCheckOf(record: typeof datasetProvenance): ItemCheck | null {
  const items = record.datasets.find((d) => d.name === CHECKED_ITEMS_DATASET);
  return items?.verifiedAgainst ?? null;
}

/** How far behind the data is, and what its item facts were last checked against: read from the refresh and provenance records. */
export function dataFreshness(refresh: DataRefreshRecord, record: typeof datasetProvenance = datasetProvenance): DataFreshness {
  const check = itemCheckOf(record);
  return {
    pinnedBuild: refresh.clientBuild,
    newestBuild: refresh.newestKnownBuild,
    newestOn: refresh.newestKnownOn,
    behind: isNewer(refresh.newestKnownBuild, refresh.clientBuild),
    itemCheckApiBuild: check?.apiBuild ?? null,
    itemCheckOn: check?.verifiedOn ?? null,
  };
}

/** The lines to show under a "Game data" footnote: none when the data is current and nothing was checked. */
export function dataFreshnessLines(freshness: DataFreshness): { id: "behind" | "itemCheck"; text: string }[] {
  const lines: { id: "behind" | "itemCheck"; text: string }[] = [];
  if (freshness.behind) {
    lines.push({
      id: "behind",
      text: DATA_FRESHNESS_COPY.behind(
        freshness.pinnedBuild,
        freshness.newestBuild,
        formatUtcDay(freshness.newestOn, DAY, "en-US"),
      ),
    });
  }
  if (freshness.itemCheckApiBuild && freshness.itemCheckOn) {
    lines.push({
      id: "itemCheck",
      text: DATA_FRESHNESS_COPY.itemCheck(freshness.itemCheckApiBuild, formatUtcDay(freshness.itemCheckOn, DAY, "en-US")),
    });
  }
  return lines;
}
