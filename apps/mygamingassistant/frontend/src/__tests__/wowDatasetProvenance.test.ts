import { describe, expect, it } from "vitest";
import record from "@mygamingassistant/api-client/wow/data/provenance/datasetProvenance.json";
import dataRefresh from "@mygamingassistant/api-client/wow/data/dataRefresh.json";

const SOURCES = ["Forever client", "Blizzard API", "Classic db", "Classic Era client", "In-game capture", "hand-written", "verification record"];

describe("the dataset provenance record", () => {
  it("is for the build the data was refreshed to", () => {
    expect(record.pinnedClientBuild).toBe(dataRefresh.clientBuild);
    expect(record.newestKnownClientBuild).toBe(dataRefresh.newestKnownBuild);
  });

  it("lists datasets, each with a name, a source and a build (or the reason there is none)", () => {
    expect(record.datasets.length).toBeGreaterThan(50);
    for (const row of record.datasets) {
      expect(row.name, "name").toBeTruthy();
      expect(SOURCES, row.name).toContain(row.source);
      if (row.builtFrom === null) {
        const known = row.source === "hand-written" || (row.builtFromBasis === "not recorded" && "sourceNote" in row);
        expect(known, `${row.name} has no build and no reason`).toBe(true);
      } else {
        expect(row.builtFrom, row.name).not.toBe("");
      }
    }
  });

  it("names every dataset once", () => {
    const names = record.datasets.map((d) => d.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("a Classic fallback names only Forever tables that were checked, or says none was", () => {
    const fallbacks = record.datasets.filter((d) => d.role === "classic fallback");
    expect(fallbacks.length).toBeGreaterThan(0);
    for (const row of fallbacks) {
      const tables = (row as { foreverTables?: string | { notFound: string[]; found: string[] } }).foreverTables;
      expect(tables, row.name).toBeDefined();
      if (typeof tables === "string") {
        expect(tables, row.name).toContain("no Forever client table was checked");
        continue;
      }
      for (const table of tables?.notFound ?? []) expect(record.foreverTableCheck.tablesNotFound, row.name).toContain(table);
      for (const table of tables?.found ?? []) expect(record.foreverTableCheck.tablesFound, row.name).toContain(table);
    }
    expect(record.foreverTableCheck.tablesNotFound).toContain("Vendor");
    expect(record.foreverTableCheck.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("records each item check with its API build and day", () => {
    const checked = record.datasets.filter((d) => d.verifiedAgainst);
    expect(checked.length).toBeGreaterThan(0);
    for (const row of checked) {
      expect(row.verifiedAgainst?.apiBuild, row.name).toBeTruthy();
      expect(row.verifiedAgainst?.verifiedOn, row.name).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});
