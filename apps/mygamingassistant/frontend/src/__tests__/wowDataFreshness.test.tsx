import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import DataFreshnessNote from "@/games/wow-forever/components/whatsNew/DataFreshnessNote";
import itemsVerification from "@mygamingassistant/api-client/wow/data/verification/items.json";
import dataRefreshJson from "@mygamingassistant/api-client/wow/data/dataRefresh.json";
import { dataFreshness, dataFreshnessLines } from "@mygamingassistant/api-client/wow/lib/whatsNew/dataFreshness";
import { ITEM_CHECK } from "@mygamingassistant/api-client/wow/lib/whatsNew/itemCheckRecord";
import type { DataRefreshRecord } from "@mygamingassistant/api-client/wow/types/whatsNew/dataRefreshRecord";

const REFRESH: DataRefreshRecord = {
  clientBuild: "1.60.1.71037",
  refreshedOn: "2026-11-23",
  newestKnownBuild: "1.60.1.71346",
  newestKnownOn: "2026-12-09",
};

describe("dataFreshness", () => {
  it("is behind when a newer client build is known, and says which and when", () => {
    const freshness = dataFreshness(REFRESH, ITEM_CHECK);
    expect(freshness.behind).toBe(true);
    const behind = dataFreshnessLines(freshness).find((l) => l.id === "behind");
    expect(behind?.text).toBe(
      "A newer Forever build is out: patch 1.60.1 (build 71346), Dec 9, 2026. This data is from patch 1.60.1 (build 71037).",
    );
  });

  it("is not behind when the newest known build is the data's own", () => {
    const freshness = dataFreshness({ ...REFRESH, newestKnownBuild: REFRESH.clientBuild, newestKnownOn: REFRESH.refreshedOn }, null);
    expect(freshness.behind).toBe(false);
    expect(dataFreshnessLines(freshness).map((l) => l.id)).not.toContain("behind");
  });

  it("compares builds by number, not as text", () => {
    expect(dataFreshness({ ...REFRESH, clientBuild: "1.60.1.9999", newestKnownBuild: "1.60.1.10000" }, null).behind).toBe(true);
    expect(dataFreshness({ ...REFRESH, clientBuild: "1.60.2.1", newestKnownBuild: "1.60.1.99999" }, null).behind).toBe(false);
  });

  it("says which fields were checked against which API build, on which day, and how many items are missing or differ", () => {
    const check = dataFreshnessLines(dataFreshness(REFRESH, ITEM_CHECK)).find((l) => l.id === "itemCheck");
    const fields = itemsVerification.fields.map((f) => f.replace(/([A-Z])/g, " $1").toLowerCase()).join(", ");
    const day = new Date(`${itemsVerification.verifiedOn}T00:00:00Z`).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
    const count = (n: number) => n.toLocaleString("en-US");
    expect(check?.text).toBe(
      `Item ${fields} were checked against Blizzard's Game Data API (build ${itemsVerification.apiBuild}) on ${day}: ${count(itemsVerification.checked)} items, ${count(itemsVerification.missing.length)} not in the API and ${count(Object.keys(itemsVerification.differs).length)} that differ from it.`,
    );
    expect(check?.text).not.toMatch(/\(.*\(/);
  });

  it("says nothing about a check the record doesn't hold", () => {
    expect(dataFreshnessLines(dataFreshness(REFRESH, null)).map((l) => l.id)).toEqual(["behind"]);
  });

  it("the committed refresh record names a newest build no older than the pinned one", () => {
    const committed: DataRefreshRecord = dataRefreshJson;
    expect(committed.newestKnownBuild).toBeTruthy();
    expect(Number(committed.newestKnownBuild.split(".")[3])).toBeGreaterThanOrEqual(Number(committed.clientBuild.split(".")[3]));
  });
});

describe("DataFreshnessNote", () => {
  it("shows the item check line under a footnote", () => {
    render(<DataFreshnessNote />);
    expect(screen.getByTestId("wow-data-freshness-itemCheck")).toBeInTheDocument();
  });

  it("says a newer build is out when the record is behind", () => {
    render(<DataFreshnessNote refresh={REFRESH} />);
    expect(screen.getByTestId("wow-data-freshness-behind")).toHaveTextContent(
      "A newer Forever build is out: patch 1.60.1 (build 71346), Dec 9, 2026. This data is from patch 1.60.1 (build 71037).",
    );
  });
});
