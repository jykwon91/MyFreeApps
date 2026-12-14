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
import {
  NO_SOURCE_LOOT_TAG,
  NO_SOURCE_TRAINERS_TAG,
  NO_SOURCE_VENDOR_TAG,
} from "@mygamingassistant/api-client/wow/data/provenance/noSourceTags";
import raidPrepVerification from "@mygamingassistant/api-client/wow/data/verification/raidPrepItems.json";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { RaidSupplyContext } from "@/games/wow-forever/components/raidPrep/RaidSupplyHowTo";
import type { RaidPrepItem } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepItem";
import { MemoryRouter } from "react-router-dom";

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

  it("a No Forever source tag names the tables that were checked and are missing, and says the API wasn't checked", () => {
    for (const tag of [NO_SOURCE_LOOT_TAG, NO_SOURCE_VENDOR_TAG, NO_SOURCE_TRAINERS_TAG, PRE_BIS_PROOF.bossDrop, PRE_BIS_PROOF.vendor]) {
      expect(tag.provenance).toBe(PROVENANCE.noSource);
      expect(tag.detail).toContain(foreverTableCheck.build);
      expect(tag.detail).toContain("Blizzard's Game Data API hasn't been checked");
    }
    expect(NO_SOURCE_LOOT_TAG.detail).toContain("JournalEncounterItem");
    expect(NO_SOURCE_VENDOR_TAG.detail).toContain("NPCVendor");
    expect(NO_SOURCE_TRAINERS_TAG.detail).toContain("TrainerAbility");
    for (const table of ["JournalEncounterItem", "Vendor", "NPCVendor", "TrainerAbility"]) expect(foreverTableCheck.tablesNotFound).toContain(table);
  });

  it("facts whose Forever tables exist are never No Forever source", () => {
    for (const table of ["SkillLineAbility", "QuestLineXQuest", "CreatureDifficulty", "AreaPOI", "TaxiNodes", "LFGDungeons", "ContentTuning"]) {
      expect(foreverTableCheck.tablesFound).toContain(table);
    }
  });

  it("only the shared per-fact modules use PROVENANCE.noSource, so every use is tied to a checked table", () => {
    const allowed = new Set(["noSourceTags.ts", "itemSectionProvenance.ts", "gearSourceProvenance.ts", "placeKindLabels.ts", "provenance.ts", "provenanceLabels.ts", "provenanceIcons.ts"]);
    const sources = {
      ...import.meta.glob("../**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }),
      ...import.meta.glob("../../../api-client/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }),
      ...import.meta.glob("../../../mobile/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }),
    } as Record<string, string>;
    const users = Object.entries(sources)
      .filter(([path, text]) => !/\.test\.tsx?$/.test(path) && text.includes("PROVENANCE.noSource"))
      .map(([path]) => path.split("/").pop() ?? path);
    expect(Object.keys(sources).length).toBeGreaterThan(500);
    expect(users.filter((name) => !allowed.has(name))).toEqual([]);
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
