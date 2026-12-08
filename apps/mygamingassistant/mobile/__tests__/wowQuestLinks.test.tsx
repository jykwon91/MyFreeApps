/** Every link to a quest page leads to a quest: no dead ends (the row's Must Fix 11), and the item page's quest rows open it. */
import { CLASSIC_ITEM_SHARDS } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageShards";
import { decodeClassicItem } from "@mygamingassistant/api-client/wow/lib/itemPages/decodeClassicItem";
import { loadLibrary } from "@mygamingassistant/api-client/wow/lib/library/loadLibrary";
import { loadChangeRows } from "@mygamingassistant/api-client/wow/lib/changes/loadChangeRows";
import { loadQuestDetail } from "@mygamingassistant/api-client/wow/lib/quests/loadQuestDetail";
import { loadQuestSeen } from "@mygamingassistant/api-client/wow/lib/quests/loadQuestSeen";
import { loadQuestShard } from "@mygamingassistant/api-client/wow/lib/quests/loadQuestShard";
import { loadQuestIndex } from "@mygamingassistant/api-client/wow/lib/quests/loadQuestIndex";
import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { renderApp } from "../test-support/renderApp";
import { wowPhoneHref } from "../src/utils/wowPhoneHref";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const QUEST_HREF = /^\/wow-forever\/quests\/(\d+)$/;

describe("the links to quest pages", () => {
  it("open in the app", () => {
    expect(wowPhoneHref(questPageHref(1234))).toBe("/wow-forever/quests/1234");
  });

  it("from every Changes quest row lead to a quest", async () => {
    const rows = await loadChangeRows("quests");
    const hrefs = rows.map((row) => row.href);
    expect(rows.length).toBeGreaterThan(0);
    expect(hrefs.filter((href) => href === null || !QUEST_HREF.test(href))).toEqual([]);
    const missing: string[] = [];
    for (const href of hrefs as string[]) {
      const { quest } = await loadQuestDetail(Number(QUEST_HREF.exec(href)?.[1]));
      if (quest === null) missing.push(href);
    }
    expect(missing).toEqual([]);
  });

  it("from every Library reward quest lead to a quest", async () => {
    const { quests } = await loadLibrary();
    expect(quests.length).toBeGreaterThan(0);
    const missing: number[] = [];
    for (const each of quests) {
      const { quest } = await loadQuestDetail(each.id);
      if (quest === null) missing.push(each.id);
    }
    expect(missing).toEqual([]);
  });

  it("an item page lists a quest that has no page as plain text, not a link to Quest not found", async () => {
    await renderApp("/wow-forever/items/21184");
    expect(await screen.findByText(/Stalwart's Battlegear/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Stalwart's Battlegear/ })).toBeNull();
  });

  it("from every item-page quest row that links lead to a quest, and a row without a page is plain text", async () => {
    const rows = new Map<number, boolean>();
    for (const load of Object.values(CLASSIC_ITEM_SHARDS)) {
      const file = await load();
      for (const itemId of Object.keys(file.items)) {
        for (const quest of decodeClassicItem(file, Number(itemId)).quests) rows.set(quest.id, quest.hasPage);
      }
    }
    expect(rows.size).toBeGreaterThan(700);
    const linkedButMissing: number[] = [];
    const pageButUnlinked: number[] = [];
    for (const [id, hasPage] of rows) {
      const { quest } = await loadQuestDetail(id);
      if (hasPage && quest === null) linkedButMissing.push(id);
      if (!hasPage && quest !== null) pageButUnlinked.push(id);
    }
    expect(linkedButMissing).toEqual([]);
    expect(pageButUnlinked).toEqual([]);
    expect([...rows.values()].filter((hasPage) => !hasPage).length).toBeGreaterThan(50);
  });

  it("from every quest in the list lead to a quest: the Classic shard or the seen file has each one", async () => {
    const index = await loadQuestIndex();
    const seen = await loadQuestSeen();
    const named = index.entries.filter((entry) => entry.name !== null);
    const missing: number[] = [];
    for (const entry of named) {
      const shard = await loadQuestShard(entry.id);
      if (!(String(entry.id) in shard.quests) && !(String(entry.id) in seen.quests)) missing.push(entry.id);
    }
    expect(named.length).toBeGreaterThan(1000);
    expect(missing).toEqual([]);
  });
});

describe("the screens that link to a quest", () => {
  it("a Library reward quest's title opens its page", async () => {
    const { quests } = await loadLibrary();
    await renderApp("/wow-forever/library");
    await fireEvent.press(await screen.findByRole("link", { name: quests[0].title }));
    expect(screen).toHavePathname(questPageHref(quests[0].id));
    await act(async () => router.back());
    expect(screen).toHavePathname("/wow-forever/library");
  });

  it("an item page's quest row opens the quest's page, and Back returns to the item page", async () => {
    const { quest } = await loadQuestDetail(4740);
    if (!quest) throw new Error("no quest");
    const itemPath = `/wow-forever/items/${quest.choices[0].id}`;
    await renderApp(itemPath);
    await fireEvent.press(await screen.findByRole("link", { name: new RegExp(`^“.*”$`) }));
    expect(screen).toHavePathname(expect.stringMatching(QUEST_HREF));
    await act(async () => router.back());
    expect(screen).toHavePathname(itemPath);
  });
});
