import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import DungeonQuests from "@/games/wow-forever/components/dungeons/quests/DungeonQuests";
import {
  DUNGEON_QUESTS_EMPTY,
  QUEST_CHAIN_AFTER_SHOWN,
  QUEST_GIVER_MAP_SCALE,
  QUEST_SHARING_COPY,
} from "@mygamingassistant/api-client/wow/data/dungeons/dungeonPageConfig";
import { WORLD_MAP_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/worldMap/mapMarks";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { findDungeon } from "@mygamingassistant/api-client/wow/lib/dungeons/decodeDungeons";
import { decodeDungeonQuests } from "@mygamingassistant/api-client/wow/lib/dungeons/decodeDungeonQuests";
import { questSharing } from "@mygamingassistant/api-client/wow/lib/dungeons/questSharing";
import {
  moreQuestsText,
  objectiveText,
  questClassesText,
  questLevelText,
  questsForFaction,
  questStepText,
  rewardCountText,
} from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import { loadDungeons } from "@mygamingassistant/api-client/wow/lib/dungeons/loadDungeons";
import { questGiverMapHref } from "@mygamingassistant/api-client/wow/lib/dungeons/questGiverMapHref";
import { questProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/questProvenance";
import type { DungeonDataFiles } from "@mygamingassistant/api-client/wow/types/dungeons/dungeonDataFiles";
import type { DungeonQuest } from "@mygamingassistant/api-client/wow/types/dungeons/dungeonQuest";
import type { LootItemInfo } from "@mygamingassistant/api-client/wow/types/dungeons/lootItemInfo";
import type { WorldZone } from "@mygamingassistant/api-client/wow/types/worldMap";
import { decodeMapViewFragment } from "@mygamingassistant/api-client/wow/worldMap/mapViewShare";
import QuestObjectiveText from "@/games/wow-forever/components/dungeons/quests/QuestObjectiveText";
import { iconSources, itemIconFile } from "./wowIconFiles";

const KEEP = 10;
const QUEST_COLUMNS = ["id", "title", "level", "minLevel", "side", "classes", "givers", "chain", "objectives", "rewards", "choices", "enders", "shareable", "after", "skill"];

function files(): Pick<DungeonDataFiles, "quests" | "seenQuests"> {
  return {
    quests: {
      questColumns: QUEST_COLUMNS,
      giverColumns: ["kind", "id", "name", "zone", "subzone", "x", "y", "instance"],
      objectiveColumns: ["kind", "id", "count"],
      targetColumns: ["name", "instance"],
      instances: { [KEEP]: [3, 5, 404] },
      quests: {
        "1": [1, "Lead In", 18, 15, "A", "", [["npc", 8, "Old Scout", 100, "", 10, 10, null]], [], [], [], [], [], true, [2, 3, 6], [165, 200]],
        "2": [2, "Second Step", 19, 15, "A", "", [], [1], [], [], [], [], true, [3, 6], [165, 225]],
        "3": [3, "Into the Keep", 22, 18, "A", "warrior,nobody", [["npc", 7, "Captain Hale", 100, "Old Hill", 56.3, 47.5, null]], [1, 2],
          [["npc", 50, 2], ["item", 60, 10], ["item", 61, 1]], [[9001, 1]], [[9002, 1], [9999, 1]], ["npc:7"], true, [6]],
        "5": [5, "Lost Letter", 20, 16, "N", "", [["item", 61, "Torn Letter", null, "", null, null, KEEP]], [], [], [], [], [], false, []],
        "6": [6, "Report to the King", 24, 18, "A", "", [["npc", 9, "King", 100, "", 50, 50, null]], [1, 2, 3], [], [], [], [], true, []],
      },
      targets: {
        "npc:7": ["Captain Hale", null],
        "npc:50": ["Keep Lord", KEEP],
        "item:60": ["Red Bandana", null],
        "item:61": ["Torn Letter", KEEP],
      },
    },
    seenQuests: {
      seenOn: "2026-11-07",
      columns: ["title", "level", "minLevel", "objectives", "rewards", "choices", "shareable", "seenOn"],
      quests: {
        // An older row: the client's sharing flag wasn't read then (null), and its own day.
        "2": ["Second Step (Forever)", 20, 15, [], [], [], null, "2026-11-01"],
        "3": ["Into the Keep!", 23, 18, [["npc", 50, 1]], [[9002, 3]], [], false, "2026-11-07"],
      },
    },
  };
}

const ITEMS: ReadonlyMap<number, LootItemInfo> = new Map([
  [9001, { name: "Hale's Blade", slot: "one_hand", itemType: "Sword" }],
  [9002, { name: "Keep Shield", slot: "off_hand", itemType: "Shield" }],
]);
const ZONES: ReadonlyMap<number, WorldZone> = new Map([
  [100, { id: 100, name: "Hillshire", kind: "zone", continent: 0, parent: 0, bounds: [0, 1000, 0, 1000] } as WorldZone],
]);

function decoded(): DungeonQuest[] {
  return decodeDungeonQuests(files(), ITEMS, ZONES)(KEEP);
}

describe("decodeDungeonQuests", () => {
  it("lists the instance's quests in the file's order, skipping ids it doesn't have", () => {
    expect(decoded().map((q) => q.id)).toEqual([3, 5]);
    expect(decodeDungeonQuests(files(), ITEMS, ZONES)(99)).toEqual([]);
  });

  it("prefers what the Forever client saw for title, levels, objectives and rewards", () => {
    const [quest] = decoded();
    expect(quest.title).toBe("Into the Keep!");
    expect(quest.level).toBe(23);
    expect(quest.objectives).toEqual([{ kind: "npc", id: 50, name: "Keep Lord", count: 1, insideDungeon: true }]);
    expect(quest.rewards).toEqual([{ id: 9002, name: "Keep Shield", count: 3 }]);
    expect(quest.choices).toEqual([]);
    expect(quest.seenOn).toBe("2026-11-07");
  });

  it("gives a quest the hardest profession need of it and the quests before it", () => {
    const [intoTheKeep, lostLetter] = decodeDungeonQuests(files(), ITEMS, ZONES)(KEEP);
    expect(intoTheKeep.skill).toEqual({ skillLine: 165, level: 225 });
    expect(lostLetter.skill).toBeNull();
  });

  it("keeps Classic facts for a quest the client hasn't seen, dropping rewards with no Forever name", () => {
    const unseen = files();
    unseen.seenQuests.quests = {};
    const [quest] = decodeDungeonQuests(unseen, ITEMS, ZONES)(KEEP);
    expect(quest.title).toBe("Into the Keep");
    expect(quest.objectives.map((o) => [o.name, o.count, o.insideDungeon])).toEqual([
      ["Keep Lord", 2, true],
      ["Red Bandana", 10, false],
      ["Torn Letter", 1, true],
    ]);
    expect(quest.rewards).toEqual([{ id: 9001, name: "Hale's Blade", count: 1 }]);
    expect(quest.choices).toEqual([{ id: 9002, name: "Keep Shield", count: 1 }]);
    expect(quest.seenOn).toBeNull();
  });

  it("places givers on their zone, marks inside ones, and names the chain and enders", () => {
    const [quest, letter] = decoded();
    expect(quest.givers).toEqual([
      { kind: "npc", id: 7, side: null, name: "Captain Hale", place: { zoneId: 100, zoneName: "Hillshire", subzone: "Old Hill", x: 56.3, y: 47.5 }, insideDungeon: false },
    ]);
    expect(quest.chain).toEqual([
      { id: 1, title: "Lead In", level: 18, giver: "Old Scout" },
      { id: 2, title: "Second Step (Forever)", level: 20, giver: null },
    ]);
    expect(quest.enders).toEqual([{ name: "Captain Hale", side: null }]);
    expect(quest.classes).toEqual(["warrior"]);
    expect(letter.givers).toEqual([{ kind: "item", id: 61, side: null, name: "Torn Letter", place: null, insideDungeon: true }]);
    expect(letter.side).toBe("N");
  });

  it("reads sharing from the client when it said, else from Classic, and each seen quest's own day", () => {
    const [quest, letter] = decoded();
    expect([quest.shareable, quest.shareableSeen]).toEqual([false, true]);
    expect([letter.shareable, letter.shareableSeen]).toEqual([false, false]);
    const unseen = files();
    unseen.seenQuests.quests = {};
    const [classic] = decodeDungeonQuests(unseen, ITEMS, ZONES)(KEEP);
    expect([classic.shareable, classic.shareableSeen]).toEqual([true, false]);
    expect(questSharing(null, true)).toEqual({ shareable: true, shareableSeen: false });
    expect(questSharing(true, false)).toEqual({ shareable: true, shareableSeen: true });
    expect(questSharing(null, null)).toEqual({ shareable: null, shareableSeen: false });
  });

  it("names the quests after it, next first", () => {
    const [quest, letter] = decoded();
    expect(quest.after).toEqual([{ id: 6, title: "Report to the King", level: 24, giver: "King" }]);
    expect(letter.after).toEqual([]);
  });

  it("throws on a missing column", () => {
    const broken = files();
    broken.quests.questColumns = QUEST_COLUMNS.filter((c) => c !== "givers");
    expect(() => decodeDungeonQuests(broken, ITEMS, ZONES)).toThrow(/dungeonQuests.json: missing column givers/);
  });
});

describe("quest text, links and badges", () => {
  it("filters by faction, keeping quests for both sides", () => {
    const quests = decoded();
    expect(questsForFaction(quests, "A").map((q) => q.id)).toEqual([3, 5]);
    expect(questsForFaction(quests, "H").map((q) => q.id)).toEqual([5]);
  });

  it("says where a quest is in its line, and how many more follow", () => {
    const step = { id: 1, title: "S", level: 1, giver: null };
    expect(questStepText({ chain: [step, step], after: [step] })).toBe("Step 3 of 4");
    expect(questStepText({ chain: [], after: [step] })).toBe("Step 1 of 2");
    expect(questStepText({ chain: [], after: [] })).toBeNull();
    expect(moreQuestsText(0)).toBeNull();
    expect(moreQuestsText(1)).toBe("then 1 more quest");
    expect(moreQuestsText(4)).toBe("then 4 more quests");
  });

  it("formats levels, classes, objectives and counts", () => {
    expect(questLevelText({ level: 23, minLevel: 18 })).toBe("Level 23 · from level 18");
    expect(questLevelText({ level: 60, minLevel: 60 })).toBe("Level 60");
    expect(questClassesText({ classes: ["warrior", "paladin"] })).toBe("Warrior, Paladin");
    expect(objectiveText({ kind: "npc", name: "Edwin VanCleef", count: 1 })).toBe("Kill Edwin VanCleef");
    expect(objectiveText({ kind: "item", name: "Red Silk Bandana", count: 10 })).toBe("Collect Red Silk Bandana × 10");
    expect(objectiveText({ kind: "object", name: "Altar", count: 1 })).toBe("Use Altar");
    expect(rewardCountText(1)).toBe("");
    expect(rewardCountText(5)).toBe("× 5");
  });

  it("links a giver to the World Map, zoomed in with one read-only mark on it", () => {
    const href = questGiverMapHref("Captain Hale", { zoneId: 100, zoneName: "Hillshire", subzone: "", x: 56.3, y: 47.5 });
    expect(href.startsWith(`${WORLD_MAP_PAGE_PATH}?m=100#view=1~100~`)).toBe(true);
    const view = decodeMapViewFragment(href.slice(href.indexOf("#")));
    expect(view?.mapId).toBe(100);
    expect(view?.viewport.scale).toBe(QUEST_GIVER_MAP_SCALE);
    expect(view?.marks.marks.map((m) => [m.label, m.x, m.y, m.style])).toEqual([["Captain Hale", 56.3, 47.5, "quest"]]);
  });

  it("tags seen quests with the day, never shifted by the time zone, and the rest as Classic", () => {
    expect(questProvenance(null)).toEqual({ provenance: "noSource" });
    const seen = questProvenance("2026-11-07");
    expect(seen.provenance).toBe("seen");
    expect(seen.date).toBe(new Date(Date.UTC(2026, 10, 7)).toLocaleDateString(undefined, { timeZone: "UTC" }));
  });
});

describe("the Quests section", () => {
  beforeEach(() => window.localStorage.clear());

  function renderSection(quests: DungeonQuest[]) {
    return render(
      <MemoryRouter>
        <DungeonQuests dungeon={{ quests }} />
      </MemoryRouter>,
    );
  }

  it("opens a quest to its giver, chain, objectives inside the dungeon and rewards", async () => {
    renderSection(decoded());
    const rows = screen.getAllByTestId("dungeon-quest-row");
    expect(rows).toHaveLength(2);
    const toggle = within(rows[0]).getByTestId("dungeon-quest-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const details = within(rows[0]).getByTestId("dungeon-quest-details");
    expect(within(details).getByTestId("quest-giver-map-link").getAttribute("href")).toMatch(/^\/wow-forever\/map\?m=100#view=1~/);
    expect(within(details).getByRole("link", { name: /Directions/ }).getAttribute("href")).toContain("dir=1");
    const chain = within(details).getAllByRole("listitem").filter((li) => li.closest("[data-testid=quest-chain]"));
    expect(chain.map((li) => li.textContent)).toEqual([
      "Lead In · level 18 · from Old Scout",
      "Second Step (Forever) · level 20",
      "Into the Keep! · this quest",
      "Report to the King · level 24 · from King",
    ]);
    expect(within(details).getByRole("heading", { name: /^Quest chain/ })).toBeInTheDocument();
    expect(within(within(details).getByTestId("quest-chain")).queryAllByRole("link")).toHaveLength(0);
    expect(within(details).getByTestId("quest-sharing-detail")).toHaveTextContent(QUEST_SHARING_COPY.notShareable.detail);
    const objective = within(details).getByTestId("quest-objective");
    expect(objective).toHaveAttribute("data-inside", "true");
    expect(within(objective).getByTestId("quest-inside-dungeon")).toBeInTheDocument();
    expect(within(details).getByRole("link", { name: "Keep Shield" }).getAttribute("href")).toBe("/wow-forever/items/9002");
    const badges = within(rows[0]).getAllByTestId("provenance-badge").map((b) => b.getAttribute("data-provenance"));
    expect(badges).toContain("seen");
    expect(badges).toContain("noSource");
  });

  it("shows only the empty line for a dungeon with no quests: no faction toggle, no claim over nothing", () => {
    renderSection([]);
    const section = screen.getByTestId("dungeon-quests");
    expect(section).toHaveTextContent(DUNGEON_QUESTS_EMPTY.none);
    expect(within(section).queryByRole("radiogroup")).toBeNull();
    expect(within(section).queryByText(/Every quest here/)).toBeNull();
  });

  it("badges each row with whether it can be shared and its step in the line", () => {
    renderSection(decoded());
    const [keep, letter] = screen.getAllByTestId("dungeon-quest-row");
    expect(within(keep).getByTestId("quest-sharing")).toHaveTextContent("Can't share");
    expect(within(keep).getByTestId("quest-step")).toHaveTextContent("Step 3 of 4");
    expect(within(letter).getByTestId("quest-sharing")).toHaveTextContent("Can't share");
    expect(within(letter).queryByTestId("quest-step")).toBeNull();
  });

  it("marks a shareable quest, tags the sharing fact Classic when the client didn't say, and caps the quests after", async () => {
    const lead = { id: 1, title: "Lead In", level: 18, giver: null };
    const after = [2, 3, 4, 5, 6].map((id) => ({ id, title: `Next ${id}`, level: 20, giver: null }));
    const [keep] = decoded();
    renderSection([{ ...keep, chain: [lead], after, shareable: true, shareableSeen: false }]);
    const row = screen.getByTestId("dungeon-quest-row");
    expect(within(row).getByTestId("quest-sharing")).toHaveTextContent("Shareable");
    expect(within(row).getByTestId("quest-sharing")).toHaveAttribute("data-shareable", "true");
    await userEvent.click(within(row).getByTestId("dungeon-quest-toggle"));
    const details = within(row).getByTestId("dungeon-quest-details");
    const sharing = within(details).getByTestId("quest-sharing-detail").closest("[data-testid=quest-fact]") as HTMLElement;
    expect(within(sharing).getByTestId("provenance-badge")).toHaveAttribute("data-provenance", "noSource");
    const chain = within(within(details).getByTestId("quest-chain")).getAllByRole("listitem");
    expect(chain).toHaveLength(2 + QUEST_CHAIN_AFTER_SHOWN);
    expect(within(details).getByTestId("quest-chain-more")).toHaveTextContent(`then ${after.length - QUEST_CHAIN_AFTER_SHOWN} more quests`);
  });

  it("shows no sharing badge or fact when no source says whether it can be shared", async () => {
    const [keep] = decoded();
    renderSection([{ ...keep, chain: [], after: [], shareable: null, shareableSeen: false }]);
    const row = screen.getByTestId("dungeon-quest-row");
    expect(within(row).queryByTestId("quest-sharing")).toBeNull();
    expect(within(row).queryByTestId("quest-step")).toBeNull();
    await userEvent.click(within(row).getByTestId("dungeon-quest-toggle"));
    expect(within(row).queryByTestId("quest-sharing-detail")).toBeNull();
    expect(within(row).queryByTestId("quest-chain")).toBeNull();
  });

  it("follows the saved faction, and the toggle changes it", async () => {
    window.localStorage.setItem(PLAYER_SETTINGS_STORAGE_KEY, JSON.stringify({ faction: "H", classId: "warlock", zoneId: null, level: null, position: null }));
    renderSection(decoded());
    expect(screen.getAllByTestId("dungeon-quest-row").map((r) => r.getAttribute("data-quest-id"))).toEqual(["5"]);
    await userEvent.click(screen.getByRole("radio", { name: "Alliance" }));
    expect(screen.getAllByTestId("dungeon-quest-row")).toHaveLength(2);
  });

  it("says when there are no quests", () => {
    renderSection([]);
    expect(screen.getByText("No quests for this dungeon in our data yet.")).toBeInTheDocument();
  });
});

describe("the committed quest data", () => {
  it("gives every Classic dungeon quests, with The Defias Brotherhood's chain, giver and seen rewards", async () => {
    const data = await loadDungeons();
    for (const d of data.dungeons.filter((x) => !x.newInForever)) {
      expect(d.quests.length, d.name).toBeGreaterThan(0);
      for (const q of d.quests) {
        expect(q.title).not.toBe("");
        expect(q.level).toBeGreaterThan(0);
        for (const r of [...q.rewards, ...q.choices]) expect(r.name).not.toBe("");
      }
    }
    const vc = findDungeon(data, "deadmines")?.quests.find((q) => q.id === 166);
    expect(vc?.givers[0]).toMatchObject({ name: "Gryan Stoutmantle", place: { zoneId: 1436, zoneName: "Westfall" } });
    expect(vc?.chain.length).toBeGreaterThan(0);
    expect(vc?.seenOn).not.toBeNull();
    expect(vc?.choices.map((c) => c.id)).toContain(6087);
    const gnomeregan = findDungeon(data, "gnomeregan")?.quests ?? [];
    expect(gnomeregan.filter((q) => q.title === "The Sparklematic 5200!")).toHaveLength(1);
  });
});

describe("quest item icons", () => {
  beforeEach(() => window.localStorage.clear());

  it("shows the item's icon on an item giver", async () => {
    render(
      <MemoryRouter>
        <DungeonQuests dungeon={{ quests: decoded() }} />
      </MemoryRouter>,
    );
    const row = screen.getAllByTestId("dungeon-quest-row").find((r) => r.getAttribute("data-quest-id") === "5") as HTMLElement;
    await userEvent.click(within(row).getByTestId("dungeon-quest-toggle"));
    const sources = iconSources(within(row).getByTestId("dungeon-quest-details"));
    expect(sources.some((s) => s.includes(`/${itemIconFile(61)}.webp`))).toBe(true);
  });

  it("shows the item's icon on an item objective", () => {
    const objective = { kind: "item", id: 60, name: "Red Bandana", count: 10, insideDungeon: false } as DungeonQuest["objectives"][number];
    const { container } = render(<QuestObjectiveText objective={objective} />);
    expect(iconSources(container)[0]).toContain(`/${itemIconFile(60)}.webp`);
  });
});
