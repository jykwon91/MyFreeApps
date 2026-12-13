/**
 * No pick anywhere may be locked to the other faction. The sides checked against don't come from the
 * fields the pages filter on: a reputation's side is the Forever reputation pane's "Alliance Forces" /
 * "Horde Forces" group (Blizzard's Game Data API), a PvP rank item's side is the rank in its name.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { WOW_CLASSES } from "@mygamingassistant/api-client/wow/data/classes";
import groups from "@mygamingassistant/api-client/wow/data/character/reputationGroups.json";
import sources from "@mygamingassistant/api-client/wow/data/gear/classic/gearSources.json";
import facts from "@mygamingassistant/api-client/wow/data/gear/gearFacts.json";
import categories from "@mygamingassistant/api-client/wow/data/items/itemCategories.json";
import items from "@mygamingassistant/api-client/wow/data/items/items.json";
import rewards from "@mygamingassistant/api-client/wow/data/reputation/reputationRewards.json";
import { loadGearData } from "@mygamingassistant/api-client/wow/gear/gearDataLoader";
import { DEFAULT_GEAR_SETTINGS } from "@mygamingassistant/api-client/wow/gear/gearSettings";
import { rankLeveling, rankPreRaid } from "@mygamingassistant/api-client/wow/gear/rankGear";
import { loadClientItems } from "@mygamingassistant/api-client/wow/lib/clientItemsLoader";
import { configureWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { loadPreBisPlan } from "@mygamingassistant/api-client/wow/lib/preBis/loadPreBisPlan";
import type { ClientItemList } from "@mygamingassistant/api-client/wow/types/clientItemList";
import type { GearData } from "@mygamingassistant/api-client/wow/types/gearData";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { webPlatform } from "@/games/wow-forever/web/webPlatform";

const FACTIONS: readonly PlayerFaction[] = ["A", "H"];
const SPECS = WOW_CLASSES.flatMap((c) => c.specs.map((s) => ({ classId: c.id, specId: s.id })));
const LEVELS = [20, 40, 60];
const PER_SLOT = 10;

const sideByFaction = new Map(groups.groups.flatMap((g) => g.factions.map((id) => [id, g.side] as const)));
const sideByReputation = new Map(
  Object.entries(rewards.factions).map(([id, [name]]) => [name, sideByFaction.get(Number(id))]),
);
const reputations = facts.reputation as unknown as Record<string, [string, string]>;
const ALLIANCE_RANKS = /^(Private|Corporal|Sergeant Major|Master Sergeant|Knight|Marshal|Field Marshal|Grand Marshal|Lieutenant Commander)\b/;
const HORDE_RANKS = /^(Grunt|Senior Sergeant|First Sergeant|Stone Guard|Blood Guard|Legionnaire|Centurion|Champion's|Lieutenant General|General|Warlord|High Warlord)\b/;

let list: ClientItemList;
let gear: GearData;

/** The other side's name when the item is locked to it, else null. */
function lockedOut(itemId: number, name: string, faction: PlayerFaction): string | null {
  const own = faction === "A" ? "alliance" : "horde";
  const reputation = reputations[String(itemId)]?.[0];
  const side = reputation ? sideByReputation.get(reputation) : null;
  if (side && side !== own) return `${faction} ${name}: ${reputation} is ${side} only`;
  if (gear.facts.get(itemId)?.pvp && (faction === "A" ? HORDE_RANKS : ALLIANCE_RANKS).test(name)) {
    return `${faction} ${name}: the other side's PvP rank`;
  }
  return null;
}

beforeAll(async () => {
  configureWowPlatform({
    ...webPlatform,
    dataFiles: {
      ...webPlatform.dataFiles,
      items: async () => items as never,
      itemCategories: async () => categories as never,
      gearFacts: async () => facts as never,
      gearSources: async () => sources as never,
    },
  });
  [list, gear] = await Promise.all([loadClientItems(), loadGearData()]);
});

describe("faction-locked gear", () => {
  it("knows which side the Forever battle factions are on", () => {
    expect(sideByReputation.get("Darkspear Raiders")).toBe("horde");
    expect(sideByReputation.get("Theramore Expeditionary Force")).toBe("alliance");
  });

  it("never reaches the other side's pre-raid plan", async () => {
    const wrong = new Set<string>();
    for (const spec of SPECS) {
      for (const faction of FACTIONS) {
        const plan = await loadPreBisPlan(list.items, gear, { ...DEFAULT_GEAR_SETTINGS, ...spec, faction });
        for (const slot of plan.slots) {
          for (const choice of [slot.pick, slot.fallback, ...slot.skipped]) {
            const why = choice && lockedOut(choice.ranked.item.id, choice.ranked.item.name, faction);
            if (why) wrong.add(why);
          }
        }
      }
    }
    expect([...wrong]).toEqual([]);
  }, 120_000);

  it("never reaches the other side's best gear, PvP included", () => {
    const wrong = new Set<string>();
    for (const spec of SPECS) {
      for (const faction of FACTIONS) {
        const settings: GearSettings = { ...DEFAULT_GEAR_SETTINGS, ...spec, faction, includePvp: true };
        const rankings = [
          rankPreRaid(list.items, gear, settings, undefined, PER_SLOT),
          ...LEVELS.map((level) => rankLeveling(list.items, gear, settings, level)),
        ];
        for (const slot of rankings.flatMap((r) => r.slots)) {
          for (const ranked of [...slot.top, ...slot.unknownEpics, ...(slot.nextUpgrade ? [slot.nextUpgrade] : [])]) {
            const why = lockedOut(ranked.item.id, ranked.item.name, faction);
            if (why) wrong.add(why);
          }
        }
      }
    }
    expect([...wrong]).toEqual([]);
  }, 120_000);
});
