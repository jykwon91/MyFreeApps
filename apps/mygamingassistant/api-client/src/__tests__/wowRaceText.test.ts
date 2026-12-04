import { describe, expect, it } from "vitest";
import { PROVENANCE_DETAIL } from "../wow/data/provenance/provenanceLabels";
import { raceStartZoneTag } from "../wow/lib/races/raceStartZoneTag";
import { racialTextLines } from "../wow/lib/races/racialTextLines";

describe("a racial's text lines", () => {
  it("leaves a single version for every class unlabelled", () => {
    expect(racialTextLines([{ classes: null, text: "Sees." }])).toEqual([{ key: "all", label: null, text: "Sees." }]);
  });

  it("names each version's classes, and calls the rest other classes", () => {
    expect(
      racialTextLines([
        { classes: ["mage", "priest"], text: "A" },
        { classes: null, text: "B" },
      ]),
    ).toEqual([
      { key: "mage,priest", label: "Mage, Priest", text: "A" },
      { key: "all", label: "Other classes", text: "B" },
    ]);
  });
});

describe("a starting zone's source tag", () => {
  it("is Classic data, or Unconfirmed with the reason", () => {
    expect(raceStartZoneTag({ basis: "classic" })).toEqual({ provenance: "classic" });
    expect(raceStartZoneTag({ basis: "unconfirmed" })).toEqual({ provenance: "unconfirmed", detail: PROVENANCE_DETAIL.newRaceStart });
  });
});
