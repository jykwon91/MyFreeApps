/** A made-up character and world, just big enough for the advisor's checks. */
import { resolveWeights } from "../../wow/scoring/resolveWeights";
import { DEFAULT_GEAR_SETTINGS } from "../../wow/gear/gearSettings";
import recipeSpellData from "../../wow/data/character/recipeSpells.json";
import type { AdvisorInput } from "../../wow/types/advisor/advisorInput";
import type { CharacterItem } from "../../wow/types/character/characterItem";
import type { ClientItem } from "../../wow/types/clientItem";

export function clientItem(id: number, name: string, over: Partial<ClientItem> = {}): ClientItem {
  return {
    id, name, quality: "rare", slot: "neck", itemType: null, itemLevel: 60, requiredLevel: 0, armor: null, weapon: null,
    stats: {}, classes: null, damageUnknown: false, otherEffects: 0, spellPowerUnknown: false, randomSuffix: false, ...over,
  };
}

export function wornItem(slot: string, id: number, over: Partial<CharacterItem> = {}): CharacterItem {
  return {
    slot, item_id: id, name: `Worn ${id}`, quality: "uncommon", item_level: 40, inventory_type: slot, inventory_type_name: slot,
    subclass_name: null, binding: null, armor: null, weapon: null, stats: [], enchantments: [], permanently_enchanted: false,
    spells: [], set_name: null, requirements: [], durability: null, durability_low: false, description: null, ...over,
  };
}

interface Options {
  worn?: CharacterItem[];
  bank?: number[];
  bags?: boolean;
  prices?: null;
  productPrice?: number;
}

export function advisorInput({ worn = [wornItem("NECK", 1)], bank = [], bags = true, prices, productPrice = 500_000 }: Options = {}): AdvisorInput {
  const items = [clientItem(1, "Old Neck"), clientItem(2, "Better Neck")];
  const price = (itemId: number, name: string, marketValue: number) => [itemId, { itemId, name, marketValue, minBuyout: marketValue, quantity: 50, listings: 20 }] as const;
  const settings = { ...DEFAULT_GEAR_SETTINGS, classId: "warlock" as const };
  return {
    character: {
      slug: "testy-tester", name: "Testy", surname: "Tester", level: 60, race: "Human", class_id: 9, class_name: "Warlock", gender: "Male",
      faction: "alliance", guild: null, guild_slug: null, ruleset: null, equipped_item_level: 40, last_login: "2026-01-01T00:00:00Z",
      has_render: false, items: worn, stats: null, talents: null, pvp: null, dungeons: null,
      collections: { mounts: null, pets: null },
      professions: {
        primaries: [
          { id: 197, name: "Tailoring", skill: 300, max_skill: 300, recipes: [{ id: 10487, name: "Mooncloth" }] as never },
          { id: 182, name: "Herbalism", skill: 70, max_skill: 75, recipes: [] },
        ],
        secondaries: [],
      },
      reputations: [{ id: 529, name: "Argent Dawn", standing: "Friendly", tier: 4, value: 100, max: 6000 }],
    },
    settings,
    items: new Map(items.map((i) => [i.id, i])),
    itemList: items,
    gear: { sources: new Map(), facts: new Map(), unobtainable: new Set(), equipStats: new Map(), clientBuild: "test" },
    score: (item) => (item.id === 2 ? 30 : 10),
    weights: resolveWeights({ classId: "warlock", specId: settings.specId, bracket: "level60", currentHitPct: null }).weights,
    plan: { slots: [], enchants: [], oils: [], chains: new Map(), patterns: new Map(), clashes: new Map(), instances: new Map(), world: {} as never },
    prices:
      prices === null
        ? null
        : { sourceUpdatedAt: "2026-01-01T00:00:00Z", byId: new Map([price(14342, "Mooncloth", productPrice), price(14256, "Felcloth", 4000)]) } as never,
    cut: 0.05,
    bags: bags
      ? { character: "Testy Tester", savedAt: 1, items: Object.fromEntries(bank.map((id) => [id, { bags: 0, bank: 1, mail: 0, auctions: 0, unbound: 0 }])) }
      : null,
    log: null,
    quests: [],
    completed: new Set(),
    now: Date.parse("2026-01-02T00:00:00Z"),
    recipeBook: [],
    recipeList: {},
    recipeSpells: recipeSpellData.spells,
    reputation: { rewards: [], factions: new Map(), earn: new Map(), clientBuild: "test" },
    cooldowns: [
      { spell: 18560, profession: "tailoring", name: "Mooncloth", skill: 250, cooldownMs: 342_000_000, item: null, reagents: [{ id: 14256, name: "Felcloth", count: 2 }], creates: { id: 14342, name: "Mooncloth", count: 1 }, shared: null, focus: "Moonwell" },
    ],
    questDetails: new Map(),
    questLeads: [],
    services: { rows: [], zones: [] },
    unscoredEffects: new Set(),
  };
}
