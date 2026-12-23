import { describe, expect, it } from "vitest";
import { buildAdvice } from "../wow/lib/advisor/buildAdvice";
import { freshnessNotes } from "../wow/lib/advisor/freshnessNotes";
import { fromClientData } from "../wow/lib/toCompareItem";
import { scoreItem } from "../wow/scoring/scoreItem";
import { questFlags } from "../wow/lib/advisor/questFlags";
import { advisorInput, clientItem, wornItem } from "./support/advisorFixtures";
import type { QuestLead } from "../wow/types/advisor/questLead";

const byId = (input: ReturnType<typeof advisorInput>) => Object.fromEntries(buildAdvice(input).flags.map((f) => [f.id, f]));

describe("cooldown crafts", () => {
  it("flags one that sells for more than its materials, with what you own and that readiness is unknown", () => {
    const flag = byId(advisorInput())["cooldown:18560"];
    expect(flag.title).toBe("Make Mooncloth and sell it");
    expect(flag.evidence.join(" ")).toContain("You have 0 Mooncloth.");
    expect(flag.steps.map((s) => s.text).join(" ")).toContain("isn't known");
    expect(flag.steps.map((s) => s.text).join(" ")).toContain("Moonwell");
  });

  it("says nothing when the materials cost more, and says so when there's no price", () => {
    expect(byId(advisorInput({ productPrice: 10 }))["cooldown:18560"]).toBeUndefined();
    const none = buildAdvice(advisorInput({ prices: null }));
    expect(none.unknowns.map((u) => u.id)).toContain("cooldown:18560");
  });

  it("uses the addon's reading", () => {
    const input = advisorInput();
    input.log = { savedAt: 1, known: [], cooldowns: { "testy tester": { 18560: { readyAt: input.now / 1000 + 7200, seenAt: 0 } } } };
    expect(byId(input)["cooldown:18560"].steps.map((s) => s.text).join(" ")).toContain("On cooldown for about 2 hours");
  });
});

describe("gear", () => {
  it("flags a better item sitting in the bank, ahead of other power flags, with the set bonus it would cost", () => {
    const set = { name: "Test Set", pieces: [1], bonuses: [{ needs: 1, text: "+8 All Resistances.", active: true }] };
    const input = advisorInput({ worn: [wornItem("NECK", 1, { item_set: set })], bank: [2] });
    const flag = byId(input)["owned:2"];
    expect(flag.title).toBe("Put on Better Neck (Neck)");
    expect(flag.steps[0].text).toContain("1 in the bank.");
    expect(flag.replaces?.warnings.join(" ")).toContain("turns off a Test Set bonus");
  });

  it("asks for a look at a stored pre-raid item when what's worn can't be scored", () => {
    const input = advisorInput({ worn: [wornItem("NECK", 99)], bank: [2] });
    input.plan.slots = [{ label: "Neck", pick: { ranked: { item: input.items.get(2), score: 30 }, ways: [] }, fallback: null }] as never;
    expect(byId(input)["owned:2"].title).toBe("Compare Better Neck with your Worn 99 (Neck)");
  });

  it("ranks a stored item by its crit rating and its Equip spell together", () => {
    const input = advisorInput({ bank: [2] });
    input.items = new Map([...input.items, [2, clientItem(2, "Better Neck", { stats: { crit_rating: 7 } })]]);
    input.gear = { ...input.gear, equipStats: new Map([[2, { spell_power: 24 }]]) };
    input.score = (item) => scoreItem(fromClientData(String(item.id), item, "test"), { weights: input.weights, role: "caster", currentHitPct: null }).total;
    const without = input.score(clientItem(2, "Better Neck", { stats: { spell_power: 24 } }));
    const flag = byId(input)["owned:2"];
    const gain = Number(/scores ([\d.]+) higher/.exec(flag.why)?.[1]);
    expect(gain).toBeGreaterThan(without);
    expect(buildAdvice(input).unknowns.map((u) => u.id)).not.toContain("gear:ratings");
  });

  it("names stored gear with a rating that has no sourced conversion", () => {
    const input = advisorInput({ bank: [2] });
    input.items = new Map([...input.items, [2, clientItem(2, "Odd Neck", { stats: { expertise_rating: 5 } })]]);
    input.score = () => 0;
    const unknown = buildAdvice(input).unknowns.find((u) => u.id === "gear:ratings");
    expect(unknown?.reason).toContain("Odd Neck");
    expect(unknown?.reason).toContain("expertise or defense rating");
  });

  it("says owned gear wasn't checked without the bags", () => {
    expect(buildAdvice(advisorInput({ bags: false })).unknowns.map((u) => u.id)).toContain("gear:owned");
  });
});

const lead = (over: Partial<QuestLead> = {}): QuestLead => ({
  itemId: 2,
  proof: { provenance: "classic", detail: "" },
  steps: [{ questId: 900, title: "A Quest", proof: { provenance: "classic", detail: "" }, minLevel: 50, giver: null, objectives: [], turnIn: null, instanceId: null, side: "N", sideUnknown: false, classes: [] }],
  api: null,
  ...over,
});

describe("quests", () => {
  const api = { id: 900, title: "A Quest", minLevel: null, faction: null, classes: [], reputations: [], type: null, items: [], choices: [2] };

  it("suggests picking one up, and says the reward is Classic data only", () => {
    const [flag] = questFlags({ ...advisorInput(), questLeads: [lead()] }).flags;
    expect(flag.title).toBe('Pick up "A Quest" for Better Neck');
    expect(flag.unconfirmed?.join(" ")).toContain("doesn't list Better Neck as a reward");
  });

  it.each([
    ["warlock", 7631, "Dreadsteed of Xoroth", "Dreadsteed"],
    ["paladin", 7647, "Judgment and Redemption", "Charger"],
  ] as const)("names the %s epic mount without saying what it costs", (classId, id, name, mount) => {
    const base = advisorInput();
    const input = { ...base, settings: { ...base.settings, classId }, quests: [{ id, name }] };
    const flag = questFlags(input).flags.find((f) => f.id === `quest:${id}`);
    expect(flag?.why).toBe(`It's in your log and leads to the ${mount}, your epic mount.`);
  });

  it("leaves out a finished quest", () => {
    expect(questFlags({ ...advisorInput(), completed: new Set([900]), questLeads: [lead()] }).flags).toEqual([]);
  });

  it("only suggests a reputation quest inside its band", () => {
    const band = (min: number, max: number) => lead({ api: { ...api, reputations: [{ id: 529, name: "Argent Dawn", min, max }] } });
    const input = advisorInput();
    expect(questFlags({ ...input, questLeads: [band(3000, 8999)] }).flags).toHaveLength(1);
    expect(questFlags({ ...input, questLeads: [band(9000, 20999)] }).flags).toHaveLength(0);
  });

  it("keeps raid quests you haven't started to one shared flag", () => {
    const raid = lead({ api: { ...api, type: "Raid" } });
    expect(questFlags({ ...advisorInput(), questLeads: [raid] }).flags.map((f) => f.id)).toEqual(["quests:raid"]);
  });

  it("lists a link once when two raid chains share their next step, so a card never has two links to the same place", () => {
    const input = advisorInput();
    const step = (questId: number) => ({ ...lead().steps[0], questId, title: `Quest ${questId}` });
    const chain = (final: number) => lead({ api: { ...api, id: final, type: "Raid" }, steps: [step(900), step(final)] });
    const sharing = [chain(901), chain(902)];
    const [flag] = questFlags({ ...input, questLeads: sharing }).flags;
    expect(flag.id).toBe("quests:raid");
    const targets = flag.links.map((link) => link.to);
    expect(targets).toEqual(["/wow-forever/quests/900"]);
    expect(new Set(targets).size).toBe(targets.length);
  });
});

describe("missing recipes", () => {
  const entry = (spell: number, name: string, makes: number) => ({
    key: `tailoring:${spell}`, profession: "tailoring", name, skill: 250, spec: null, sourceUnknown: false,
    makes: { id: makes, name, count: 1, quality: "rare" }, reagents: [{ id: 14256, name: "Felcloth", count: 1 }],
    learn: { kind: "trainer", skill: 250, estimated: false, newInForever: false }, recipeSources: null,
  });

  it("flags a listed recipe that isn't known and pays, counts the others, and leaves out what Blizzard doesn't list", () => {
    const input = advisorInput();
    input.cooldowns = [];
    input.recipeList = { "197": [[10487, "Mooncloth"], [12689, "Argent Boots"], [12691, "Argent Shoulders"], [999999, "Unheard Of"]] };
    input.recipeBook = [
      entry(18560, "Mooncloth", 14342),
      entry(23664, "Argent Boots", 14342),
      entry(23665, "Argent Shoulders", 3),
      entry(1, "Not In Forever", 14342),
    ] as never;
    const listed = buildAdvice(input).flags.filter((f) => f.group === "recipes");
    expect(listed.map((f) => f.id)).toEqual(["recipe:tailoring:23664", "recipes:197"]);
    expect(listed[0].steps.map((s) => s.text)).toContain("Train it from a Tailoring trainer at skill 250.");
    expect(listed[1].title).toBe("1 more Tailoring recipe you don't know");
    expect(listed[1].evidence.join(" ")).toContain("Blizzard also lists 1 that our data has no details for.");
  });
});

describe("skills, materials and freshness", () => {
  it("flags a skill at its cap and an unlearned secondary", () => {
    const flags = byId(advisorInput());
    expect(flags["skill:182"].title).toBe("Train the next Herbalism rank");
    expect(flags["skill:356"].title).toBe("Learn Fishing");
  });

  it("marks bags saved before the last log out as stale", () => {
    const now = Date.parse("2026-01-03T00:00:00Z");
    const notes = freshnessNotes({ now, lastLogin: "2026-01-02T12:00:00Z", pricesAt: null, bagsAt: Date.parse("2026-01-01T00:00:00Z"), logAt: null });
    const bags = notes.find((n) => n.id === "bags");
    expect(bags?.stale).toBe(true);
    expect(bags?.text).toContain("upload it again");
  });
});
