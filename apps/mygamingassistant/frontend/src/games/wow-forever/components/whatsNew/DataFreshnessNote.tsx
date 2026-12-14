import dataRefreshJson from "@mygamingassistant/api-client/wow/data/dataRefresh.json";
import { dataFreshness, dataFreshnessLines } from "@mygamingassistant/api-client/wow/lib/whatsNew/dataFreshness";
import type { DataRefreshRecord } from "@mygamingassistant/api-client/wow/types/whatsNew/dataRefreshRecord";

const DATA_REFRESH: DataRefreshRecord = dataRefreshJson;

/** How far behind the game data is and what it was last checked against, read from the refresh and provenance records. */
export default function DataFreshnessNote() {
  const lines = dataFreshnessLines(dataFreshness(DATA_REFRESH));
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
