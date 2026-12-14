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
import {
  NO_SOURCE_QUEST_TAG,
  NO_SOURCE_ROUTE_TAG,
  NO_SOURCE_RULE_TAG,
  NO_SOURCE_TRAINERS_TAG,
} from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import raidPrepVerification from "@mygamingassistant/api-client/wow/data/verification/raidPrepItems.json";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { PROVENANCE, type Provenance } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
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

  it("every shared tag for a fact Forever doesn't publish is No Forever source", () => {
    const tags: Provenance[] = [
      NO_SOURCE_QUEST_TAG.provenance,
      NO_SOURCE_ROUTE_TAG.provenance,
      NO_SOURCE_RULE_TAG.provenance,
      NO_SOURCE_TRAINERS_TAG.provenance,
      PRE_BIS_PROOF.bossDrop.provenance,
      PRE_BIS_PROOF.worldDrop.provenance,
      PRE_BIS_PROOF.container.provenance,
      PRE_BIS_PROOF.vendor.provenance,
      PRE_BIS_PROOF.recipeSource.provenance,
      PRE_BIS_PROOF.questSteps.provenance,
      PRE_BIS_PROOF.instance.provenance,
      PRE_BIS_PROOF.route.provenance,
      RAID_PREP_PROOF.classicSource.provenance,
    ];
    expect(new Set(tags)).toEqual(new Set([PROVENANCE.noSource]));
  });
});

describe("Raid prep provenance", () => {
  it("the consumable line is our advice, and the item check is a separate Game files tag", () => {
    expect(RAID_PREP_PROOF.consumable.provenance).toBe(PROVENANCE.advice);
    expect(RAID_PREP_PROOF.classicAdvice.provenance).toBe(PROVENANCE.advice);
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
