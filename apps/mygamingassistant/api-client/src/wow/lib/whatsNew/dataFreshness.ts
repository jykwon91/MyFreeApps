import { DATA_FRESHNESS_COPY } from "../../data/whatsNew/dataFreshnessCopy";
import { FRESHNESS_DAY_FORMAT } from "../../data/whatsNew/dataFreshnessConfig";
import itemsVerification from "../../data/verification/items.json";
import type { DataFreshness } from "../../types/whatsNew/dataFreshness";
import type { DataRefreshRecord } from "../../types/whatsNew/dataRefreshRecord";
import type { ItemCheck } from "../../types/whatsNew/itemCheck";
import { formatUtcDay } from "../formatUtcDay";

const ITEM_CHECK: ItemCheck = {
  apiBuild: itemsVerification.apiBuild,
  verifiedOn: itemsVerification.verifiedOn,
  fields: itemsVerification.fields,
  checked: itemsVerification.checked,
  notInApi: itemsVerification.missing.length,
  differ: Object.keys(itemsVerification.differs).length,
};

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

/** How far behind the data is, and what its item facts were last checked against: read from the refresh and verification records. */
export function dataFreshness(refresh: DataRefreshRecord, itemCheck: ItemCheck | null = ITEM_CHECK): DataFreshness {
  return {
    pinnedBuild: refresh.clientBuild,
    newestBuild: refresh.newestKnownBuild,
    newestOn: refresh.newestKnownOn,
    behind: isNewer(refresh.newestKnownBuild, refresh.clientBuild),
    itemCheck,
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
        formatUtcDay(freshness.newestOn, FRESHNESS_DAY_FORMAT, "en-US"),
      ),
    });
  }
  if (freshness.itemCheck) {
    lines.push({
      id: "itemCheck",
      text: DATA_FRESHNESS_COPY.itemCheck(freshness.itemCheck, formatUtcDay(freshness.itemCheck.verifiedOn, FRESHNESS_DAY_FORMAT, "en-US")),
    });
  }
  return lines;
}
