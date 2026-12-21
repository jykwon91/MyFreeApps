import dataRefreshJson from "@mygamingassistant/api-client/wow/data/dataRefresh.json";
import { dataFreshness, dataFreshnessLines } from "@mygamingassistant/api-client/wow/lib/whatsNew/dataFreshness";
import { ITEM_CHECK } from "@mygamingassistant/api-client/wow/lib/whatsNew/itemCheckRecord";
import type { DataRefreshRecord } from "@mygamingassistant/api-client/wow/types/whatsNew/dataRefreshRecord";

const COMMITTED_REFRESH: DataRefreshRecord = dataRefreshJson;

/** How far behind the game data is and what it was last checked against, read from the refresh and provenance records. */
export default function DataFreshnessNote({ refresh = COMMITTED_REFRESH }: { refresh?: DataRefreshRecord }) {
  const lines = dataFreshnessLines(dataFreshness(refresh, ITEM_CHECK));
  return (
    <>
      {lines.map((line) => (
        <p key={line.id} data-testid={`wow-data-freshness-${line.id}`}>
          {line.text}
        </p>
      ))}
    </>
  );
}
