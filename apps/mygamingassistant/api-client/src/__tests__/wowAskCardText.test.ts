import { describe, expect, it } from "vitest";
import { ASK_COPY } from "../wow/data/ask/askCopy";
import { ASK_PHASE } from "../wow/data/ask/askPhases";
import { dungeonSummaryLine, itemDetailLine, npcDetailLine, npcOriginLine, npcRouteLine, npcTitleText, placeDetailLine, raresMetaLine } from "../wow/lib/ask/askCardText";
import { askPhaseLine } from "../wow/lib/ask/askPhaseLine";

const ORIGIN = { label: "Desolace", zoneId: 1443, x: 50, y: 50, fromMessage: true };

describe("the lines the Ask cards say", () => {
  it("puts an NPC's area and distance on one line, its title in angle brackets, and its route only when it isn't a plain walk", () => {
    expect(npcDetailLine({ area: "Goldshire, Elwynn Forest", distance: "about 6 min" })).toBe("Goldshire, Elwynn Forest · about 6 min");
    expect(npcTitleText({ title: "Warlock Trainer" })).toBe("<Warlock Trainer>");
    expect(npcRouteLine({ route: "walk → fly to Auberdine" })).toBe(ASK_COPY.routeLine("walk → fly to Auberdine"));
    expect(npcRouteLine({ route: "walk" })).toBeNull();
    expect(npcRouteLine({ route: null })).toBeNull();
  });

  it("says where the results are measured from, or nothing when that isn't known", () => {
    expect(npcOriginLine(ORIGIN)).toBe(`${ASK_COPY.fromLabel} Desolace`);
    expect(npcOriginLine(null)).toBeNull();
  });

  it("adds a place's levels, an item's required level and a dungeon's entry level only when it has them", () => {
    expect(placeDetailLine({ label: "Goldshire", levels: "10–20" })).toBe("Goldshire · 10–20");
    expect(placeDetailLine({ label: "Goldshire", levels: "" })).toBe("Goldshire");
    expect(itemDetailLine({ slot: "head", requiredLevel: 20 })).toBe(`Head · ${ASK_COPY.requiredLevel(20)}`);
    expect(itemDetailLine({ slot: "head", requiredLevel: 0 })).toBe("Head");
    expect(dungeonSummaryLine({ levelMin: 15, levelMax: 20, requiredLevel: 10, zones: ["Westfall"] })).toBe(`${ASK_COPY.levels("15–20")} · ${ASK_COPY.canEnter(10)} · Westfall`);
    expect(dungeonSummaryLine({ levelMin: 15, levelMax: 20, requiredLevel: null, zones: [] })).toBe(ASK_COPY.levels("15–20"));
  });

  it("says how many rares are shown, near where when a place is known", () => {
    expect(raresMetaLine(ORIGIN, 5, 12)).toBe(`${ASK_COPY.nearLabel} Desolace · ${ASK_COPY.raresFound(5, 12)}`);
    expect(raresMetaLine(null, 5, 12)).toBe(ASK_COPY.raresFound(5, 12));
  });
});

describe("what an answer in progress says it is doing", () => {
  it("names the human check and Claude thinking, and leaves a tool's own step lines to say what runs", () => {
    expect(askPhaseLine(ASK_PHASE.checking, [])).toBe(ASK_COPY.checking);
    expect(askPhaseLine(ASK_PHASE.thinking, ["Looking up macros…"])).toBe(ASK_COPY.thinking);
    expect(askPhaseLine(ASK_PHASE.tools, ["Looking up macros…"])).toBeNull();
    expect(askPhaseLine(ASK_PHASE.tools, [])).toBe(ASK_COPY.thinking);
  });
});
