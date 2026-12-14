import { describe, expect, it } from "vitest";
import { buildAdvice } from "../wow/lib/advisor/buildAdvice";
import { questFlags } from "../wow/lib/advisor/questFlags";
import { replacesFor } from "../wow/lib/advisor/replacesFor";
import { wornPiece } from "../wow/lib/advisor/wornGear";
import { advisorInput, clientItem, wornItem } from "./support/advisorFixtures";
import type { QuestLead } from "../wow/types/advisor/questLead";
import type { QuestLeadStep } from "../wow/types/advisor/questLeadStep";

const step = (questId: number, title: string, over: Partial<QuestLeadStep> = {}): QuestLeadStep => ({
  questId, title, proof: { provenance: "classic", detail: "" }, minLevel: 50, giver: null, objectives: [], turnIn: null, instanceId: null, side: "N", sideUnknown: false, classes: [],
  ...over,
});

const spot = { zoneId: 1448, zoneName: "Felwood", subzone: "Bloodvenom Falls", x: 41.5, y: 45 };

const lead: QuestLead = {
  itemId: 2,
  proof: { provenance: "classic", detail: "" },
  api: null,
  steps: [
    step(900, "First", {
      giver: { name: "Impsy", spot, insideDungeon: false },
      objectives: [{ kind: "item", id: 20613, name: "Rotting Wood", count: 10, insideDungeon: false }],
      turnIn: { name: "Impsy", spot: null },
    }),
    step(901, "Last", { instanceId: 109 }),
  ],
};

describe("quest card", () => {
  it("says who to see, what to collect, what's left and what it replaces", () => {
    const [flag] = questFlags({ ...advisorInput(), questLeads: [lead] }).flags;
    expect(flag.icon).toEqual({ kind: "item", itemId: 2 });
    expect(flag.why).toContain("2 quests to go, 1 needing a dungeon group.");
    expect(flag.gets).toMatchObject({ itemId: 2, name: "Better Neck" });
    expect(flag.replaces?.worn).toEqual({ id: 1, name: "Worn 1" });
    expect(flag.steps[0]).toMatchObject({ text: "Talk to Impsy and accept", spot });
    expect(flag.steps[1].refs).toEqual([{ kind: "item", id: 20613, name: "Rotting Wood", count: 10 }]);
    expect(flag.steps[2]).toMatchObject({ text: "Hand it in to Impsy", spot });
    expect(flag.steps[3].text).toBe("Then (needs a dungeon group)");
  });

  it("says when who gives it and who takes it aren't known", () => {
    const [flag] = questFlags({ ...advisorInput(), questLeads: [{ ...lead, steps: [step(900, "Lost")] }] }).flags;
    const text = flag.steps.map((s) => s.text).join(" ");
    expect(text).toContain("Who gives this quest isn't in our data.");
    expect(text).toContain("Who takes this quest back isn't in our data.");
  });
});

describe("what an item replaces", () => {
  const item = clientItem(2, "Better Neck", { stats: { spell_power: 12, stamina: 1 } });

  it("lists each stat that goes up or down", () => {
    const input = advisorInput();
    input.items = new Map([...input.items, [1, clientItem(1, "Old Neck", { stats: { stamina: 5 } })]]);
    expect(replacesFor(input, item, wornPiece(input, "NECK"), "Neck").changes).toEqual([
      { text: "+12 Spell damage & healing", better: true },
      { text: "-4 Stamina", better: false },
    ]);
  });

  it("says nothing is compared when the worn piece isn't in our data, and names an empty slot", () => {
    const unknown = advisorInput({ worn: [wornItem("NECK", 99)] });
    expect(replacesFor(unknown, item, wornPiece(unknown, "NECK"), "Neck").changes).toBeNull();
    const empty = advisorInput({ worn: [] });
    expect(replacesFor(empty, item, wornPiece(empty, "NECK"), "Neck").worn).toBeNull();
  });
});

describe("every card", () => {
  it("leads with an icon and has a next step", () => {
    const input = advisorInput({ bank: [2] });
    const { flags } = buildAdvice({ ...input, questLeads: [lead] });
    for (const flag of flags) {
      expect(flag.icon, flag.id).toBeDefined();
      expect(flag.steps.length, flag.id).toBeGreaterThan(0);
    }
  });
});
