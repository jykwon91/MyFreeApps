/**
 * The Help each other tab's simulated picks: who is ranked by their stored simulation, what the rest are told,
 * how stored results become cards, and how a gain reads. All data is made up.
 *
 * Recipes: 55423 → spell 1257368 "Novice Arcanist's Sash" (item 253885), 55424 → 1257369 "Novice Ardent's
 * Sash" (253887); enchanting.json has "Enchant Bracer - Strength" (spell 13661) and "Enchant Bracer - Stamina" (13648).
 */
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import GuildMatchCard from "@/games/wow-forever/components/guild/GuildMatchCard";
import { PROFESSION_SKILL_LINES } from "@mygamingassistant/api-client/wow/data/professions/professionSkillLines";
import { matchReagentCost } from "@mygamingassistant/api-client/wow/lib/guild/matchReagentCost";
import { selectHelpMatches } from "@mygamingassistant/api-client/wow/lib/guild/selectHelpMatches";
import { simAssumptions } from "@mygamingassistant/api-client/wow/lib/guild/sim/simAssumptions";
import { simGains } from "@mygamingassistant/api-client/wow/lib/guild/sim/simGains";
import { simNoteText } from "@mygamingassistant/api-client/wow/lib/guild/sim/simNoteText";
import { simSlotOptions } from "@mygamingassistant/api-client/wow/lib/guild/sim/simSlotOptions";
import { splitSimMembers } from "@mygamingassistant/api-client/wow/lib/guild/sim/splitSimMembers";
import type { CraftRecipe, CraftingFile } from "@mygamingassistant/api-client/wow/types/crafting";
import type { GuildHelpMember } from "@mygamingassistant/api-client/wow/types/guild/guildHelpMember";
import type { GuildSimMember } from "@mygamingassistant/api-client/wow/types/guild/sim/guildSimMember";
import type { GuildSimOption } from "@mygamingassistant/api-client/wow/types/guild/sim/guildSimOption";
import type { SimAssumedEffect } from "@mygamingassistant/api-client/wow/types/guild/sim/simAssumedEffect";
import type { SimMemberNote } from "@mygamingassistant/api-client/wow/types/guild/sim/simMemberNote";
import type { SimUncomparedCraft } from "@mygamingassistant/api-client/wow/types/guild/sim/simUncomparedCraft";
import type { SimEffect } from "@mygamingassistant/api-client/wow/types/guild/sim/simEffect";
import type { SimMetric } from "@mygamingassistant/api-client/wow/types/guild/sim/simMetric";
import type { SimSlot } from "@mygamingassistant/api-client/wow/types/guild/sim/simSlot";

const TAILORING = PROFESSION_SKILL_LINES.tailoring;
const ENCHANTING = PROFESSION_SKILL_LINES.enchanting;

function member(slug: string, opts: Partial<GuildHelpMember> = {}): GuildHelpMember {
  return {
    slug, name: slug, surname: "", class_name: "Warrior", level: 60, equipped: [], recipe_ability_ids: [],
    professions: [], professions_known: true, talents: null, ...opts,
  };
}

const tailor = (slug: string, skill: number) =>
  member(slug, { level: 20, professions: [{ profession_id: TAILORING, name: "Tailoring", skill, max_skill: 300 }] });

const dps = (gain: number, outcome: SimMetric["outcome"] = "better"): SimMetric => ({
  id: "dps", outcome, gain, comparisons: [{ measure: "dps", outcome }],
});

function option(candidateId: number, opts: Partial<GuildSimOption> = {}): GuildSimOption {
  return {
    kind: "item", candidate_id: candidateId, name: `Sash ${candidateId}`, crafters: ["ann"], needs: null,
    verdict: "upgrade", metrics: [dps(0.02)], not_counted: { gained: [], lost: [], assumptions: [], assumed: { gained: [], lost: [] } },
    computed_at: "2026-12-14T06:00:00Z", ...opts,
  };
}

const nothingLeftOut = (changes: Partial<GuildSimMember["not_counted"]> = {}): GuildSimMember["not_counted"] => ({
  worn: [], abilities: [], assumed: [], crafts: [], assumptions: [], ...changes,
});

function result(slug: string, slots: [SimSlot, GuildSimOption[]][], opts: Partial<GuildSimMember> = {}): GuildSimMember {
  return {
    slug, computed_at: "2026-12-14T06:00:00Z", not_counted: nothingLeftOut(),
    slots: slots.map(([slot, options]) => ({ slot, tried: options.length, options, uncounted: [] })), ...opts,
  };
}

function noteText(note: SimMemberNote): string {
  if (note.kind === "notCompared") throw new Error("not a text note");
  return simNoteText(note);
}

const effect = (source: string): SimEffect => ({
  slot: "trinket1", source, kind: "Use", text: "Does a thing.", reason: "Not modelled.",
});

function recipe(spell: number, itemId: number, reagentCount = 1): CraftRecipe {
  return {
    spell, name: `Sash ${itemId}`, yellow: 0, grey: 0, learn: { source: "trainer" },
    reagents: [{ id: 100, name: "Thread", count: reagentCount }],
    creates: { id: itemId, name: `Sash ${itemId}`, count: 1, quality: 2 },
  };
}

const FILES = new Map<number, Pick<CraftingFile, "recipes">>([
  [TAILORING, { recipes: [recipe(1, 11, 9), recipe(2, 12, 1)] }],
  [ENCHANTING, {
    recipes: [
      {
        spell: 13661, name: "Enchant Bracer - Strength", yellow: 0, grey: 0, reagents: [], enchant: true,
        learn: { source: "trainer" }, effect: "+5 Strength.",
      },
      {
        spell: 13648, name: "Enchant Bracer - Stamina", yellow: 0, grey: 0, reagents: [], enchant: true,
        learn: { source: "trainer" }, effect: "+5 Stamina.",
      },
    ],
  }],
]);

const slotsFor = (members: GuildHelpMember[], results: GuildSimMember[], crafters?: GuildHelpMember[]) =>
  simSlotOptions(members, new Map(results.map((r) => [r.slug, r])), FILES, new Map(), crafters);

describe("splitSimMembers", () => {
  const members = [member("bo"), member("cy", { level: 59 })];

  it("changes nothing and says nothing while no result is stored", () => {
    for (const sim of [undefined, { members: [] }]) {
      const split = splitSimMembers(members, sim);
      expect(split.simulated.size).toBe(0);
      expect(split.notes).toEqual([]);
    }
  });

  it("ranks a level-60 member with complete results, and nobody below 60", () => {
    const sim = { members: [result("bo", [["waist", [option(11)]]]), result("cy", [["waist", [option(11)]]])] };
    const split = splitSimMembers(members, sim);
    expect([...split.simulated.keys()]).toEqual(["bo"]);
    expect(split.notes).toEqual([]);
  });

  it.each([
    ["has no results", result("other", [["waist", []]]), "quick picks. No simulation of their current gear yet"],
    [
      "wears an effect the sim leaves out",
      result("bo", [["waist", []]], { not_counted: nothingLeftOut({ worn: [effect("Odd Charm"), effect("Old Ring")] }) }),
      "doesn't count an effect of Odd Charm (and 1 more) yet",
    ],
    [
      "casts something the sim only partly does",
      result("bo", [["waist", []]], { not_counted: nothingLeftOut({ abilities: [{ name: "Pet", reason: "Partly." }] }) }),
      "doesn't fully model Pet yet",
    ],
  ])("keeps quick picks for a member who %s, and says why", (_, stored, why) => {
    const split = splitSimMembers([member("bo")], { members: [stored] });
    expect(split.simulated.size).toBe(0);
    expect(noteText(split.notes[0])).toContain(why);
  });

  it("names the crafts judged without one of their effects", () => {
    const stored = result("bo", [["waist", [option(11)]]]);
    stored.slots[0].uncounted = ["One", "Two", "Three", "Four"];
    const split = splitSimMembers([member("bo")], { members: [stored] });
    expect(split.simulated.has("bo")).toBe(true);
    expect(noteText(split.notes[0])).toContain("ranked too low: One, Two, Three and 1 more.");
  });
});

describe("simSlotOptions", () => {
  const ann = tailor("ann", 100);
  const zed = tailor("zed", 300);
  const bo = member("bo", { equipped: [{ slot: "WAIST", item_id: 5, name: "Rope", item_level: 9, inventory_type: "WAIST", enchantments: [] }] });

  it("puts a result beside the worn item, made by the most skilled who knows it", () => {
    const [slot] = slotsFor([bo, ann, zed], [result("bo", [["waist", [option(11, { crafters: ["ann", "zed"] })]]])]).gear;
    expect(slot.options[0]).toMatchObject({
      type: "gear", crafter: { slug: "zed" }, worn: { name: "Rope" }, slot: { blizzard_slot: "WAIST" },
      proposed: { item_id: 11, spell: 1 }, upgrade: null, sim: { verdict: "upgrade" },
    });
  });

  it("counts only the chosen crafter's recipes", () => {
    const stored = result("bo", [["waist", [option(11, { crafters: ["ann"] }), option(12, { crafters: ["zed"] })]]]);
    const [slot] = slotsFor([bo, ann, zed], [stored], [zed]).gear;
    expect(slot.options.map((m) => m.proposed.item_id)).toEqual([12]);
  });

  it("ranks one- and two-handed results for a main hand together, upgrades before trade-offs", () => {
    const stored = result("bo", [
      ["mainHand", [option(11, { verdict: "trade_off", metrics: [dps(0.5)] })]],
      ["twoHand", [option(12, { metrics: [dps(0.01)] })]],
    ]);
    const [slot, ...rest] = slotsFor([bo, ann], [stored]).gear;
    expect(rest).toEqual([]);
    expect(slot.options.map((m) => m.proposed.item_id)).toEqual([12, 11]);
    expect(slot.options[0].worn).toBeNull();
  });

  it("finds an enchant by its recipe name", () => {
    const enchanter = member("ann", { professions: [{ profession_id: ENCHANTING, name: "Enchanting", skill: 200, max_skill: 300 }] });
    const stored = result("bo", [["wrists", [option(900, { kind: "enchant", name: "Enchant Bracer - Strength" })]]]);
    const [slot] = slotsFor([bo, enchanter], [stored]).enchant;
    expect(slot.options[0]).toMatchObject({
      type: "enchant", slot: { blizzard_slot: "WRIST", slot_label: "Bracer" },
      proposed: { spell: 13661, item_id: null, effect: "+5 Strength." },
    });
  });

  describe("an enchant the sim judged no upgrade (under 0.5%)", () => {
    const enchanter = member("ann", { professions: [{ profession_id: ENCHANTING, name: "Enchanting", skill: 200, max_skill: 300 }] });
    const bracer = (enchantments: string[]) => ({ slot: "WRIST", item_id: 6, name: "Cuffs", item_level: 9, inventory_type: "WRIST", enchantments });
    const small = (opts: Partial<GuildSimOption> = {}) =>
      option(901, { kind: "enchant", name: "Enchant Bracer - Stamina", verdict: "not_upgrade", metrics: [dps(0.003, "same")], ...opts });
    const enchantsFor = (enchantments: string[], options: GuildSimOption[]) =>
      slotsFor([member("cy", { equipped: [bracer(enchantments)] }), enchanter], [result("cy", [["wrists", options]])]).enchant;

    it("still shows on a slot worn unenchanted, so the slot isn't left with nothing", () => {
      const [slot] = enchantsFor([], [small()]);
      expect(slot.options[0]).toMatchObject({ proposed: { name: "Enchant Bracer - Stamina" }, sim: { verdict: "not_upgrade" } });
    });

    it("ranks below an upgrade for the same slot", () => {
      const upgrade = option(900, { kind: "enchant", name: "Enchant Bracer - Strength" });
      const [slot] = enchantsFor([], [small(), upgrade]);
      expect(slot.options.map((m) => m.proposed.name)).toEqual(["Enchant Bracer - Strength", "Enchant Bracer - Stamina"]);
    });

    it("is not offered over an enchant already on the slot, nor when the sim measured it worse", () => {
      expect(enchantsFor(["+3 Agility"], [small()])).toEqual([]);
      expect(enchantsFor([], [small({ metrics: [dps(-0.01, "worse")] })])).toEqual([]);
    });

    it("never brings back an item the sim judged no upgrade", () => {
      const waist = { slot: "WAIST", item_id: 5, name: "Rope", item_level: 9, inventory_type: "WAIST", enchantments: [] };
      const stored = result("cy", [["waist", [option(11, { verdict: "not_upgrade", metrics: [dps(0.003, "same")] })]]]);
      expect(slotsFor([member("cy", { equipped: [waist] }), ann], [stored]).gear).toEqual([]);
    });

    it("reads as a small gain on its card", () => {
      const [slot] = enchantsFor([], [small()]);
      const pick = { best: slot.options[0], second: null, sameGain: false, skippedBest: null };
      render(<MemoryRouter><GuildMatchCard pick={pick} prices={undefined} limitGold={null} /></MemoryRouter>);
      expect(screen.getByTestId("guild-match-sim-gains")).toHaveTextContent("Small: +0.3% DPS");
    });
  });

  it("applies the cost limit to simulated options as to quick ones", () => {
    const stored = result("bo", [["waist", [option(11, { metrics: [dps(0.04)] }), option(12)]]]);
    const price = { itemId: 100, name: "Thread", marketValue: 10_000, minBuyout: 10_000, quantity: 1, listings: 1 };
    const prices = { server: "pvp" as const, faction: "horde" as const, sourceUpdatedAt: null, byId: new Map([[100, price]]), byName: new Map() };
    const { picks } = selectHelpMatches(slotsFor([bo, ann], [stored]).gear, (m) => matchReagentCost(m, prices), 5 * 10_000);
    expect(picks[0].best.proposed.item_id).toBe(12);
    expect(picks[0].skippedBest).toEqual({ cost: 9 * 10_000 });
  });

  it("shows gains, the trade-off, assumptions, what's left out and when it was computed", () => {
    const stored = result("bo", [["waist", [option(11, {
      verdict: "trade_off",
      needs: "needs Tailoring 100",
      metrics: [
        { id: "survival", outcome: "worse", gain: -0.04, comparisons: [{ measure: "deaths", outcome: "same" }, { measure: "damageTaken", outcome: "worse" }] },
        { id: "threat", outcome: "better", gain: 0.031, comparisons: [{ measure: "tps", outcome: "better" }] },
      ],
      not_counted: { gained: [effect("Sash 11")], lost: [], assumptions: ["offHand: emptied to make room", "needs Tailoring 100"],
        assumed: { gained: [], lost: [] } },
    })]]]);
    const [slot] = slotsFor([bo, ann], [stored]).gear;
    render(
      <MemoryRouter>
        <ul><GuildMatchCard pick={{ best: slot.options[0], second: null, sameGain: false, skippedBest: null }} prices={undefined} limitGold={null} /></ul>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("guild-match-simulated")).toHaveTextContent("Simulated");
    expect(screen.getByTestId("guild-match-sim-gains")).toHaveTextContent(/Trade-off.*4\.0% more damage taken.*\+3\.1% threat/);
    expect(screen.getByTestId("guild-match-sim-assumption")).toHaveTextContent("Assumes: Off hand: emptied to make room");
    expect(screen.getByTestId("guild-match-sim-left-out")).toHaveTextContent("Not counted: Sash 11, Does a thing.");
    expect(screen.getByText("Simulated Dec 14")).toBeInTheDocument();
  });
});

const assumed = (source: string, assumption: string): SimAssumedEffect => ({
  ...effect(source), kind: "Equip", text: `${source} procs.`, rule: source, assumption,
});

const craft = (name: string, item: number | null, crafters = ["ann"]): SimUncomparedCraft => ({
  slot: "waist", kind: item === null ? "enchant" : "item", name, item, crafters,
});

describe("what a simulated number rests on, and what it wasn't compared with", () => {
  const ann = tailor("ann", 100);
  const zed = tailor("zed", 300);
  const bo = member("bo");

  function renderCard(stored: GuildSimMember) {
    const [slot] = slotsFor([bo, ann], [stored]).gear;
    render(
      <MemoryRouter>
        <ul><GuildMatchCard pick={{ best: slot.options[0], second: null, sameGain: false, skippedBest: null }} prices={undefined} limitGold={null} /></ul>
      </MemoryRouter>,
    );
  }

  it("says which effects are assumed about, and on request what was assumed and from where", () => {
    renderCard(result("bo", [["waist", [option(11, {
      not_counted: {
        gained: [], lost: [], assumptions: [],
        assumed: {
          gained: [assumed("New Charm", "assumed rate: 3 procs a minute (Classic rate, cmangos)")],
          lost: [assumed("Old Ring", "does not apply: the bonus is against Orcs")],
        },
      },
    })]]], { not_counted: nothingLeftOut({ assumed: [assumed("Worn Helm", "assumed: it never overloads")] }) }));

    const change = screen.getByRole("button", { name: "Rests on assumptions about New Charm, Old Ring" });
    const worn = screen.getByRole("button", { name: "Every number here also assumes things about worn gear: Worn Helm" });
    expect(screen.queryByText(/procs a minute/)).not.toBeInTheDocument();
    fireEvent.click(change);
    fireEvent.click(worn);

    expect(screen.getByText("Rate taken as 3 procs a minute (Classic rate, cmangos)")).toBeInTheDocument();
    expect(screen.getByText("Does not apply: the bonus is against Orcs")).toBeInTheDocument();
    expect(screen.getByText("It never overloads")).toBeInTheDocument();
    expect(screen.getByText(/you lose it/).closest("p")).toHaveTextContent('Old Ring (you lose it): “Old Ring procs.”');
  });

  it("says on the card what every number assumes about the member", () => {
    const untalented = "No talent points are spent, so the talents are the SM/DS preset's.";
    renderCard(result("bo", [["waist", [option(11)]]], { not_counted: nothingLeftOut({ assumptions: [untalented] }) }));

    expect(screen.getByTestId("guild-match-member-assumption")).toHaveTextContent(`Assumes: ${untalented}`);
  });

  it("says nothing about assumptions where there are none", () => {
    renderCard(result("bo", [["waist", [option(11)]]]));

    expect(screen.queryByTestId("guild-match-member-assumption")).not.toBeInTheDocument();

    expect(screen.queryByTestId("guild-sim-assumed")).not.toBeInTheDocument();
    expect(screen.queryByTestId("guild-sim-not-compared")).not.toBeInTheDocument();
  });

  it("names on the card the crafts for its slot the sim can't run", () => {
    renderCard(result("bo", [["waist", [option(11)]]], { not_counted: nothingLeftOut({ crafts: [craft("Sash 12", 12)] }) }));

    expect(screen.getByTestId("guild-sim-not-compared")).toHaveTextContent("Not compared, as the sim can't run:Sash 12");
  });

  it("names them in the member's note when the slot has no card", () => {
    const stored = result("bo", [["waist", [option(11)]]], {
      not_counted: nothingLeftOut({
        crafts: [{ ...craft("Enchant Bracer - Strength", null), slot: "wrists" }, craft("Sash 12", 12)],
      }),
    });
    const enchanter = member("ann", { professions: [{ profession_id: ENCHANTING, name: "Enchanting", skill: 200, max_skill: 300 }] });

    const { enchant, gear, notes } = slotsFor([bo, ann, enchanter], [stored]);

    expect(enchant).toEqual([]);
    expect(gear[0].options[0].sim?.notCompared.map((c) => c.name)).toEqual(["Sash 12"]);
    expect(notes).toMatchObject([
      { slug: "bo", kind: "notCompared", slots: [{ label: "Wrist", crafts: [{ name: "Enchant Bracer - Strength", spell: 13661 }] }] },
    ]);
  });

  it("counts only the chosen crafter's", () => {
    const stored = result("bo", [], {
      not_counted: nothingLeftOut({ crafts: [craft("Sash 11", 11, ["ann"]), craft("Sash 12", 12, ["zed"])] }),
    });

    const [note] = slotsFor([bo, ann, zed], [stored], [zed]).notes;

    expect(note).toMatchObject({ slots: [{ crafts: [{ name: "Sash 12" }] }] });
  });
});

describe("how a gain reads", () => {
  it.each<[SimMetric, string]>([
    [dps(0.0321), "+3.2% DPS"],
    [dps(0, "same"), "No real change in DPS"],
    // Under the threshold on an upgrade or trade-off: not told as a gain (only an empty slot's enchant is).
    [dps(0.003, "same"), "No real change in DPS"],
    [{ id: "healing_tank", outcome: "worse", gain: -0.012, comparisons: [{ measure: "hps", outcome: "worse" }] }, "−1.2% tank healing"],
    [{ id: "healing_raid", outcome: "better", gain: null, comparisons: [{ measure: "hps", outcome: "better" }] }, "Better raid healing"],
    [{ id: "survival", outcome: "better", gain: 0.1, comparisons: [{ measure: "deaths", outcome: "better" }] }, "10.0% fewer deaths"],
  ])("%o", (metric, text) => {
    expect(simGains([metric], "upgrade")[0].text).toBe(text);
  });

  it("tells what an enchant judged no upgrade gains, when it gains anything", () => {
    expect(simGains([dps(0.003, "same")], "not_upgrade")[0].text).toBe("Small: +0.3% DPS");
    expect(simGains([dps(0.0004, "same")], "not_upgrade")[0].text).toBe("No real change in DPS");
    expect(simGains([dps(-0.002, "same")], "not_upgrade")[0].text).toBe("No real change in DPS");
  });

  it("leaves an unknown slot id as the runner wrote it", () => {
    expect(simAssumptions(["mystery: something"], null)).toEqual(["mystery: something"]);
  });
});
