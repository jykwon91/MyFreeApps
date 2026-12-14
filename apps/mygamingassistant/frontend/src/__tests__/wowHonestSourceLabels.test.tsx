import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import RaidSupplyRow from "@/games/wow-forever/components/raidPrep/RaidSupplyRow";
import { PROVENANCE_ICON } from "@mygamingassistant/api-client/wow/data/provenance/provenanceIcons";
import {
  PROVENANCE_DESCRIPTION,
  PROVENANCE_LABEL,
  PROVENANCE_ORDER,
} from "@mygamingassistant/api-client/wow/data/provenance/provenanceLabels";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import foreverTableCheck from "@mygamingassistant/api-client/wow/data/provenance/foreverTableCheck.json";
import { PLACE_KINDS } from "@mygamingassistant/api-client/wow/data/builds/placeKindLabels";
import { gearSourceProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/gearSourceProvenance";
import { itemSectionProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/itemSectionProvenance";
import {
  NO_SOURCE_LOOT_TAG,
  NO_SOURCE_TABLES,
  NO_SOURCE_TRAINERS_TAG,
  NO_SOURCE_VENDOR_TAG,
} from "@mygamingassistant/api-client/wow/data/provenance/noSourceTags";
import raidPrepVerification from "@mygamingassistant/api-client/wow/data/verification/raidPrepItems.json";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { RaidSupplyContext } from "@/games/wow-forever/components/raidPrep/RaidSupplyHowTo";
import type { RaidPrepItem } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepItem";
import { MemoryRouter } from "react-router-dom";

// A provenance of noSource spelled out: PROVENANCE.noSource, PROVENANCE["noSource"] or provenance: "noSource".
const USES_NO_SOURCE_TAG = /PROVENANCE\s*(\.\s*noSource|\[\s*["']noSource)|provenance\s*:\s*["']noSource["']/;

describe("the two honest tags", () => {
  it("every tag has its own words, picture and explanation, and the guide lists it", () => {
    const labels = new Set(Object.values(PROVENANCE).map((p) => PROVENANCE_LABEL[p]));
    expect(labels.size).toBe(Object.values(PROVENANCE).length);
    const icons = new Set(Object.values(PROVENANCE).map((p) => PROVENANCE_ICON[p]));
    expect(icons.size).toBe(Object.values(PROVENANCE).length);
    expect([...PROVENANCE_ORDER].sort()).toEqual(Object.values(PROVENANCE).sort());
  });

  it("No Forever source says it is Classic data and that nothing exists to check it against", () => {
    expect(PROVENANCE_LABEL.noSource).toBe("No Forever source");
    expect(PROVENANCE_DESCRIPTION.noSource).toMatch(/^No Forever source: Classic data\./);
  });

  it("Our advice says it is not a game fact", () => {
    expect(PROVENANCE_DESCRIPTION.advice).toMatch(/isn't a game fact/);
  });

  it("every table a No Forever source tag stands on was checked and is missing from the Forever client", () => {
    for (const tables of Object.values(NO_SOURCE_TABLES)) {
      for (const table of tables) expect(foreverTableCheck.tablesNotFound, table).toContain(table);
    }
  });

  it("each shared tag is No Forever source, names its tables and build, and says the API wasn't checked", () => {
    const tags = [
      [NO_SOURCE_LOOT_TAG, NO_SOURCE_TABLES.loot],
      [NO_SOURCE_VENDOR_TAG, NO_SOURCE_TABLES.vendor],
      [NO_SOURCE_TRAINERS_TAG, NO_SOURCE_TABLES.trainers],
    ] as const;
    for (const [tag, tables] of tags) {
      expect(tag.provenance).toBe(PROVENANCE.noSource);
      expect(tag.detail).toContain(foreverTableCheck.build);
      expect(tag.detail).toContain(tables.join(" or "));
      expect(tag.detail).toContain("Blizzard's Game Data API hasn't been checked");
    }
    expect(PRE_BIS_PROOF.bossDrop.provenance).toBe(PROVENANCE.noSource);
    expect(PRE_BIS_PROOF.vendor.provenance).toBe(PROVENANCE.noSource);
    expect(PRE_BIS_PROOF.worldDrop.provenance).toBe(PROVENANCE.classic);
    expect(PRE_BIS_PROOF.container.provenance).toBe(PROVENANCE.classic);
  });

  it("the same fact gets the same tag on every surface", () => {
    expect(itemSectionProvenance("dungeon")).toBe(NO_SOURCE_LOOT_TAG);
    expect(itemSectionProvenance("raid")).toBe(NO_SOURCE_LOOT_TAG);
    expect(gearSourceProvenance("drop")).toBe(NO_SOURCE_LOOT_TAG);
    expect(itemSectionProvenance("vendor")).toBe(NO_SOURCE_VENDOR_TAG);
    const place = (id: string) => PLACE_KINDS.find((k) => k.id === id)?.tag;
    expect(place("dungeon")).toBe(NO_SOURCE_LOOT_TAG);
    expect(place("raid")).toBe(NO_SOURCE_LOOT_TAG);
    expect(place("vendor")).toBe(NO_SOURCE_VENDOR_TAG);
    for (const world of ["drop", "container"]) expect(place(world)?.provenance).toBe(PROVENANCE.classic);
    for (const section of ["drop", "container"] as const) expect(itemSectionProvenance(section).provenance).toBe(PROVENANCE.classic);
  });

  it("facts whose Forever tables exist are never No Forever source", () => {
    for (const table of ["SkillLineAbility", "QuestLineXQuest", "CreatureDifficulty", "AreaPOI", "TaxiNodes", "LFGDungeons", "ContentTuning"]) {
      expect(foreverTableCheck.tablesFound).toContain(table);
    }
  });

  it("no source file builds a noSource tag, in any spelling, outside the shared tag modules", () => {
    const allowed = new Set([
      "api-client/src/wow/types/provenance/provenance.ts",
      "api-client/src/wow/data/provenance/noSourceTags.ts",
      "api-client/src/wow/data/provenance/provenanceLabels.ts",
      "api-client/src/wow/data/provenance/provenanceIcons.ts",
    ]);
    const sources = {
      ...import.meta.glob("../**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }),
      ...import.meta.glob("../../../api-client/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }),
      ...import.meta.glob("../../../mobile/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }),
    } as Record<string, string>;
    const files = Object.entries(sources).filter(([path]) => !/\.test\.tsx?$/.test(path));
    expect(files.length).toBeGreaterThan(500);
    expect(files.some(([path]) => path.includes("mobile/src"))).toBe(true);
    const users = files
      .filter(([, text]) => USES_NO_SOURCE_TAG.test(text))
      .map(([path]) => path.replace(/^(\.{1,2}\/)+/, ""))
      .filter((path) => !allowed.has(path));
    expect(users).toEqual([]);
  });
});

describe("Raid prep provenance", () => {
  it("the consumable line is our advice, and the item check is a separate Game files tag", () => {
    expect(RAID_PREP_PROOF.consumable.provenance).toBe(PROVENANCE.advice);
    expect(RAID_PREP_PROOF.raidingAdvice.provenance).toBe(PROVENANCE.advice);
    expect(RAID_PREP_PROOF.itemChecked.provenance).toBe(PROVENANCE.client);
  });

  it("the item check names the API build and day from the verification record, and says only the name was checked", () => {
    expect(RAID_PREP_PROOF.itemChecked.detail).toContain(raidPrepVerification.apiBuild);
    expect(RAID_PREP_PROOF.itemChecked.detail).toContain(raidPrepVerification.verifiedOn);
    expect(raidPrepVerification.fields).toEqual(["name"]);
    expect(RAID_PREP_PROOF.itemChecked.detail).toContain("Only the name was checked");
  });

  it("a supply row shows the advice tag on 'essential · mana' and the item check beside the name", () => {
    const item = { name: "Major Mana Potion", craft: { profession: "alchemy", spell: 17580 } } as RaidPrepItem;
    const context = { recipes: new Map(), sources: { reagent: () => null }, prices: null, player: {} } as unknown as RaidSupplyContext;
    render(
      <MemoryRouter>
        <ul>
          <RaidSupplyRow row={[13444, "essential", "mana"]} item={item} checked={false} onToggle={() => undefined} context={context} />
        </ul>
      </MemoryRouter>,
    );
    const [itemCheck, advice] = screen.getAllByTestId("provenance-badge");
    expect(itemCheck).toHaveAttribute("data-provenance", PROVENANCE.client);
    expect(advice).toHaveAttribute("data-provenance", PROVENANCE.advice);
    expect(screen.getByText(/essential · mana/)).toHaveTextContent(PROVENANCE_LABEL.advice);
    expect(screen.queryByText(PROVENANCE_LABEL.classic)).not.toBeInTheDocument();
  });
});
