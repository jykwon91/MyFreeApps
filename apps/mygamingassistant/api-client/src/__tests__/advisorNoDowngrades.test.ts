/** Nothing is suggested as gear to get or put on unless it scores higher than what's in the slot it would go in. */
import { describe, expect, it } from "vitest";
import itemsFile from "../wow/data/items/items.json";
import gearFactsFile from "../wow/data/gear/gearFacts.json";
import gearSourcesFile from "../wow/data/gear/classic/gearSources.json";
import itemEffectsFile from "../wow/data/lootAddon/itemEffects.json";
import { decodeGearData } from "../wow/gear/decodeGearData";
import { scorer, scorerWeights } from "../wow/gear/rankGear";
import { withEquipStats } from "../wow/gear/withEquipStats";
import { buildAdvice } from "../wow/lib/advisor/buildAdvice";
import { questUpgrades } from "../wow/lib/advisor/questUpgrades";
import { unscoredEffects } from "../wow/lib/advisor/unscoredEffects";
import { decodeClientItems } from "../wow/lib/decodeClientItems";
import { verdictScoring } from "../wow/lib/itemCompare/verdictScoring";
import { coveredPicks } from "../wow/lib/preBis/coveredPicks";
import { advisorInput, clientItem, wornItem } from "./support/advisorFixtures";
import type { AdvisorInput } from "../wow/types/advisor/advisorInput";
import type { ClientItem } from "../wow/types/clientItem";
import type { ClientItemFile } from "../wow/types/clientItemFile";
import type { GearFactsFile } from "../wow/types/gearFactsFile";
import type { GearSourcesFile } from "../wow/types/gearSourcesFile";
import type { ItemEffectEntry } from "../wow/types/lootAddon/itemEffectEntry";
import type { QuestLead } from "../wow/types/advisor/questLead";

const list = decodeClientItems(itemsFile as unknown as ClientItemFile, []);
const gear = decodeGearData(gearFactsFile as unknown as GearFactsFile, gearSourcesFile as unknown as GearSourcesFile);
const effects = itemEffectsFile.items as unknown as Record<string, readonly ItemEffectEntry[]>;

const ABYSS_SHARD = 20534;
const WEAKNESS_ANALYZER = 272438;
const ROYAL_SEAL = 18467;

const real = (id: number): ClientItem => list.byId.get(id)!;

const lead = (itemId: number): QuestLead => ({
  itemId,
  proof: { provenance: "classic", detail: "" },
  api: null,
  steps: [{ questId: 900, title: "A Quest", proof: { provenance: "classic", detail: "" }, minLevel: 50, giver: null, objectives: [], turnIn: null, instanceId: null, side: "N", sideUnknown: false, classes: [] }],
});

/** An Affliction warlock with the game files' items, the named items on the pre-raid plan's trinket slots. */
function warlock(worn: readonly (readonly [string, number])[], planned: readonly number[], bank: number[] = []): AdvisorInput {
  const base = advisorInput({ worn: worn.map(([slot, id]) => wornItem(slot, id, { name: real(id).name })), bank });
  const score = scorer({ classId: "warlock", specId: "affliction" }, false);
  const input: AdvisorInput = {
    ...base,
    settings: { ...base.settings, specId: "affliction" },
    weights: scorerWeights({ classId: "warlock", specId: "affliction" }, false),
    items: list.byId,
    itemList: list.items,
    gear,
    score: (item) => score(item, list.clientBuild),
    unscoredEffects: unscoredEffects(effects, "warlock"),
    questLeads: planned.map(lead),
  };
  input.plan.slots = planned.map((id, index) => ({
    label: `Trinkets ${index + 1}`,
    // As the plan ranks it: Equip stats added to the item and its score.
    pick: { ranked: { item: withEquipStats(real(id), gear.equipStats), score: input.score(withEquipStats(real(id), gear.equipStats)) }, ways: [] },
    fallback: null,
  })) as never;
  return input;
}

const BOTH_TRINKETS = [["TRINKET_1", WEAKNESS_ANALYZER], ["TRINKET_2", ROYAL_SEAL]] as const;
const gets = (input: AdvisorInput) => buildAdvice(input).flags.map((f) => f.gets?.itemId);

describe("a pre-raid item that scores no better than what's worn", () => {
  const input = warlock(BOTH_TRINKETS, [ABYSS_SHARD], [ABYSS_SHARD]);

  it("gets no quest card, gear card or put-it-on card", () => {
    expect(gets(input)).not.toContain(ABYSS_SHARD);
  });

  it("has its quest line left unread", () => {
    const api = [{ id: 900, title: "A Quest", minLevel: null, faction: null, classes: [], reputations: [], type: null, items: [], choices: [ABYSS_SHARD] }];
    expect(questUpgrades(input, api).map((u) => u.item.id)).not.toContain(ABYSS_SHARD);
  });

  it("is named as not judged, because it has an effect the score can't count", () => {
    const unknown = buildAdvice(input).unknowns.find((u) => u.id === "gear:effects");
    expect(unknown?.reason).toContain("Abyss Shard");
  });

  it("doesn't name a pre-raid item that's already worn", () => {
    const wearing = warlock(BOTH_TRINKETS, [WEAKNESS_ANALYZER, ABYSS_SHARD]);
    expect(buildAdvice(wearing).unknowns.find((u) => u.id === "gear:effects")?.reason).not.toContain("Weakness Analyzer");
  });

  it("isn't an upgrade in the verdicts either, with a worn Equip spell counted", () => {
    const { score } = verdictScoring("warlock", "affliction", 60, list.clientBuild, gear);
    expect(score(real(ROYAL_SEAL))).toBeGreaterThan(score(real(ABYSS_SHARD))!);
  });

  it("isn't unlocked by reputation or learned as a recipe for its own sake", () => {
    const rep = { ...input, reputation: { ...input.reputation, rewards: [{ id: ABYSS_SHARD, name: "Abyss Shard", factionId: 529, rankIndex: 5, rank: "Honored", side: "N", classes: null, skillLine: null, teaches: null }] as never } };
    expect(buildAdvice(rep).flags.map((f) => f.id)).not.toContain("reputation:529");
  });
});

describe("one that scores higher than the weaker of the two", () => {
  it("is suggested, saying which effects the score couldn't count", () => {
    const better = warlock([["TRINKET_1", WEAKNESS_ANALYZER], ["TRINKET_2", ABYSS_SHARD]], [ROYAL_SEAL]);
    const flag = buildAdvice(better).flags.find((f) => f.id === "quest:900")!;
    expect(flag.replaces?.worn?.id).toBe(ABYSS_SHARD);
    expect(flag.replaces?.warnings.join(" ")).toContain("Abyss Shard has an effect the score doesn't count");
  });

  it("fills an empty slot", () => {
    expect(gets(warlock([["TRINKET_1", WEAKNESS_ANALYZER]], [ABYSS_SHARD]))).toContain(ABYSS_SHARD);
  });

  it("counts an Equip spell once in the pre-raid gap card", () => {
    const input = warlock([["TRINKET_1", WEAKNESS_ANALYZER], ["TRINKET_2", ABYSS_SHARD]], [ROYAL_SEAL]);
    input.questLeads = [];
    const flag = buildAdvice(input).flags.find((f) => f.id === "gap:Trinkets 1")!;
    expect(flag.replaces?.changes?.map((c) => c.text)).toContain("+6 Spell damage & healing");
  });
});

describe("the pre-raid plan against what's worn", () => {
  it("marks the picks there's no need to get, with what covers them", () => {
    const input = warlock(BOTH_TRINKETS, [ABYSS_SHARD]);
    expect(coveredPicks(input)).toEqual(new Map([[ABYSS_SHARD, "Weakness Analyzer"]]));
  });

  it("leaves a pick that would improve an empty slot", () => {
    expect(coveredPicks(warlock([["TRINKET_1", WEAKNESS_ANALYZER]], [ABYSS_SHARD])).size).toBe(0);
  });
});

describe("unscoredEffects", () => {
  it("leaves out flat Equip stats, other classes' effects and effects with no combat value", () => {
    const found = unscoredEffects(
      {
        1: [{ stat: "spell_power", value: 18, note: "equip: +18 spell power" }],
        2: [{ stat: "none", value: 0, note: "Stealth Detection" }],
        3: [{ stat: "unresolved", value: 0, note: "x", class: "warrior" }],
        4: [{ stat: "unresolved", value: 0, note: "x" }, { stat: "budget", value: 3, note: "estimate" }],
      },
      "warlock",
    );
    expect([...found]).toEqual([4]);
  });

  it("is empty for a plain item", () => {
    expect(unscoredEffects({}, "warlock").has(clientItem(1, "x").id)).toBe(false);
  });
});
