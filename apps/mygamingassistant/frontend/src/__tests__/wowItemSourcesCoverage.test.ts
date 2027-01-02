import { describe, expect, it } from "vitest";
import { ITEM_PAGE_SHARD_COUNT } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageConfig";
import { CLASSIC_ITEM_SHARDS, FOREVER_ITEM_SHARDS } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageShards";
import randomSuffix from "@mygamingassistant/api-client/wow/data/items/classic/randomSuffixItems.json";
import { decodeClientItems } from "@mygamingassistant/api-client/wow/lib/decodeClientItems";
import { decodeClassicItem } from "@mygamingassistant/api-client/wow/lib/itemPages/decodeClassicItem";
import { decodeItemFacts } from "@mygamingassistant/api-client/wow/lib/itemPages/decodeItemFacts";
import { itemSourceSections } from "@mygamingassistant/api-client/wow/lib/itemPages/itemSourceSections";
import { shardLoader } from "@mygamingassistant/api-client/wow/lib/itemPages/itemPageShard";
import type { ItemPage } from "@mygamingassistant/api-client/wow/types/itemPages/itemPage";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";

/**
 * Item pages whose "How to get it" is empty. Each fix to the item-page data lowers it; it only goes up when a
 * refresh adds items no source table lists yet (build 71346 added 397 Forever items, 387 of them with no source; build 71542 left 61 more without one).
 * A page lists another faction's vendors and quests too, so one faction's view counts every source.
 */
const ITEMS_WITH_NO_SOURCE_RATCHET = 4185;

async function shardPages(shard: number): Promise<ItemPage[]> {
  const forever = shardLoader(FOREVER_ITEM_SHARDS, shard);
  const classic = shardLoader(CLASSIC_ITEM_SHARDS, shard);
  if (!forever || !classic) throw new Error(`Item page shard ${shard} is missing`);
  const [foreverFile, classicFile] = await Promise.all([forever(), classic()]);
  return decodeClientItems(foreverFile, randomSuffix.ids).items.map((item) => ({
    item,
    facts: decodeItemFacts(foreverFile.facts[String(item.id)]),
    sources: decodeClassicItem(classicFile, item.id),
    clientBuild: foreverFile.clientBuild,
  }));
}

describe("item page sources coverage", () => {
  it("leaves no more items without a way to get them than the ratchet", async () => {
    const shards = await Promise.all(Array.from({ length: ITEM_PAGE_SHARD_COUNT }, (_, shard) => shardPages(shard)));
    const pages = shards.flat();
    const empty = pages.filter((page) => itemSourceSections(page, FACTION.alliance).length === 0);
    expect(pages.length).toBeGreaterThan(10000);
    expect(empty.length).toBeLessThanOrEqual(ITEMS_WITH_NO_SOURCE_RATCHET);
  });

  it("lists the reward of a quest no giver on the map offers (Royal Seal of Eldre'Thalas)", async () => {
    const pages = await shardPages(18467 % ITEM_PAGE_SHARD_COUNT);
    const seal = pages.find((page) => page.item.id === 18467);
    expect(seal && itemSourceSections(seal, FACTION.horde)).toEqual(["quest"]);
  });
});
