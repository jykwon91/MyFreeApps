import { describe, expect, it } from "vitest";
import { confidenceProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/confidenceProvenance";
import { gearSourceProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/gearSourceProvenance";
import { goldProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/goldProvenance";
import { itemSectionProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/itemSectionProvenance";
import { poiProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/poiProvenance";
import { ITEM_SOURCE_SECTION } from "@mygamingassistant/api-client/wow/types/itemPages/itemSourceSection";
import { PROVENANCE_DETAIL } from "@mygamingassistant/api-client/wow/data/provenance/provenanceLabels";
import { GOLD_CONFIDENCE } from "@mygamingassistant/api-client/wow/data/gold/goldTypes";
import { CONFIDENCE_BASIS } from "@mygamingassistant/api-client/wow/types/confidenceBasis";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { POI_SOURCE } from "@mygamingassistant/api-client/wow/types/worldMap";

describe("confidenceProvenance", () => {
  it("a confirmed row has no badge, whatever its basis", () => {
    expect(confidenceProvenance("confirmed")).toBeNull();
    expect(confidenceProvenance("confirmed", CONFIDENCE_BASIS.classic)).toBeNull();
  });

  it("an unconfirmed row with no basis is Unconfirmed", () => {
    expect(confidenceProvenance("unconfirmed")).toEqual({ provenance: PROVENANCE.unconfirmed });
  });

  it("a beta report is Unconfirmed with the beta detail", () => {
    expect(confidenceProvenance("unconfirmed", CONFIDENCE_BASIS.beta)).toEqual({
      provenance: PROVENANCE.unconfirmed,
      detail: PROVENANCE_DETAIL.betaReport,
    });
  });

  it("a Classic route or rule is Classic data, saying which", () => {
    expect(confidenceProvenance("unconfirmed", CONFIDENCE_BASIS.classic)).toEqual({
      provenance: PROVENANCE.classic,
      detail: PROVENANCE_DETAIL.classicRoute,
    });
    expect(confidenceProvenance("unconfirmed", CONFIDENCE_BASIS.classicRule)).toEqual({
      provenance: PROVENANCE.classic,
      detail: PROVENANCE_DETAIL.classicRule,
    });
  });
});

describe("goldProvenance", () => {
  it("maps every gold confidence", () => {
    expect(goldProvenance(GOLD_CONFIDENCE.classic)).toBe(PROVENANCE.classic);
    expect(goldProvenance(GOLD_CONFIDENCE.forever)).toBe(PROVENANCE.published);
    expect(goldProvenance(GOLD_CONFIDENCE.unknown)).toBe(PROVENANCE.unconfirmed);
  });
});

describe("gearSourceProvenance", () => {
  it("crafted is game files, quests are Classic data, boss drops have no Forever table, unknown has none", () => {
    expect(gearSourceProvenance("crafted")?.provenance).toBe(PROVENANCE.client);
    expect(gearSourceProvenance("quest")?.provenance).toBe(PROVENANCE.classic);
    expect(gearSourceProvenance("drop")?.provenance).toBe(PROVENANCE.noSource);
    expect(gearSourceProvenance("unknown")).toBeNull();
  });
});

describe("itemSectionProvenance", () => {
  it("crafted is game files; vendors and boss loot have no Forever table; the rest stays Classic data", () => {
    const expected: Record<string, string> = {
      crafted: PROVENANCE.client,
      vendor: PROVENANCE.noSource,
      dungeon: PROVENANCE.noSource,
      raid: PROVENANCE.noSource,
      quest: PROVENANCE.classic,
      drop: PROVENANCE.classic,
      container: PROVENANCE.classic,
    };
    for (const section of Object.values(ITEM_SOURCE_SECTION)) expect(itemSectionProvenance(section).provenance).toBe(expected[section]);
  });
});

describe("poiProvenance", () => {
  it("a Classic location is Classic data", () => {
    expect(poiProvenance({ source: POI_SOURCE.classic })).toEqual({ provenance: PROVENANCE.classic });
  });

  it("a captured location is Seen in game with its date", () => {
    const capturedAt = "2026-11-05T12:00:00Z";
    expect(poiProvenance({ source: POI_SOURCE.captured, capturedAt })).toEqual({
      provenance: PROVENANCE.seen,
      date: new Date(capturedAt).toLocaleDateString(),
    });
  });

  it("a capture with no date is still Seen in game", () => {
    expect(poiProvenance({ source: POI_SOURCE.captured })).toEqual({ provenance: PROVENANCE.seen, date: undefined });
  });
});
