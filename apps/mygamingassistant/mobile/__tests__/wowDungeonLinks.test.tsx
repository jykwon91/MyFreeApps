import { dungeonGuideHref } from "@mygamingassistant/api-client/wow/lib/character/characterDungeons";
import { dungeonPageHref } from "@mygamingassistant/api-client/wow/lib/dungeons/dungeonHref";
import { loadDungeons } from "@mygamingassistant/api-client/wow/lib/dungeons/loadDungeons";
import { loadDungeonInstanceSlugs } from "@mygamingassistant/api-client/wow/lib/quests/dungeonSlugForInstance";
import type { CharacterDungeon } from "@mygamingassistant/api-client/wow/types/character/characterDungeon";
import { INSTANCE_KIND } from "@mygamingassistant/api-client/wow/types/itemPages/instanceKind";
import { INSTANCE_MOB_KIND } from "@mygamingassistant/api-client/wow/types/itemPages/instanceMobKind";
import type { InstanceDrop } from "@mygamingassistant/api-client/wow/types/itemPages/instanceDrop";
import { render, screen } from "@testing-library/react-native";
import classicDungeons from "@mygamingassistant/api-client/wow/data/worldMap/classic/classicDungeons.json";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import InstanceDropRow from "../src/features/wow/sources/InstanceDropRow";
import { wowPhoneHref } from "../src/utils/wowPhoneHref";

jest.mock("expo-router", () => ({
  ...jest.requireActual("expo-router"),
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useNavigation: () => ({ getState: () => ({ index: 0, routes: [{ name: "x" }] }) }),
}));

interface TableRow {
  name: string;
  wing: string | null;
  classic: boolean;
}

const TABLE = JSON.parse(readFileSync(join(__dirname, "../../backend/data/wow/character_dungeons.json"), "utf-8")) as { dungeons?: TableRow[] } | TableRow[];
const ROWS: TableRow[] = Array.isArray(TABLE) ? TABLE : (TABLE.dungeons ?? []);
const asCharacterDungeon = (row: TableRow): CharacterDungeon => ({ ...row, boss: null, kills: null, level_min: 1, level_max: 1, required_level: null });

describe("the character sheet's dungeon links", () => {
  it("has a table to check", () => {
    expect(ROWS.filter((row) => row.classic).length).toBeGreaterThan(10);
  });

  it("every Classic dungeon on the sheet has a page, which the app opens", async () => {
    const slugs = new Set((await loadDungeons()).dungeons.map((dungeon) => dungeon.slug));
    const missing = ROWS.filter((row) => row.classic).filter((row) => {
      const href = dungeonGuideHref(asCharacterDungeon(row));
      return href === null || !slugs.has(href.split("/").pop() as string) || wowPhoneHref(href as never) === null;
    });
    expect(missing.map((row) => `${row.name} ${row.wing ?? ""}`.trim())).toEqual([]);
  });

  it("a Forever dungeon has no guide link", () => {
    for (const row of ROWS.filter((each) => !each.classic)) expect(dungeonGuideHref(asCharacterDungeon(row))).toBeNull();
  });
});

describe("the item pages' dungeon links", () => {
  it("every dungeon (a raid has no page, and its row stays plain text) the Classic dungeons file names has a dungeon page", async () => {
    const slugs = new Set((await loadDungeons()).dungeons.map((dungeon) => dungeon.slug));
    const map = await loadDungeonInstanceSlugs();
    const atInstance = classicDungeons.columns.indexOf("instance");
    const atType = classicDungeons.columns.indexOf("type");
    const dungeonIds = new Set(classicDungeons.rows.filter((row) => row[atType] === INSTANCE_KIND.dungeon).map((row) => row[atInstance] as number));
    expect(dungeonIds.size).toBeGreaterThan(10);
    expect([...dungeonIds].filter((id) => !slugs.has(map.get(id) ?? ""))).toEqual([]);
  });

  const drop: InstanceDrop = {
    name: "Boss",
    minLevel: 59,
    maxLevel: 60,
    chance: 10,
    kind: INSTANCE_MOB_KIND.boss,
    instance: { id: 1, name: "Blackrock Depths", kind: INSTANCE_KIND.dungeon, maxLevel: 59, requiredLevel: 52, entrance: null },
  };

  const slugs = new Map([[1, "blackrock-depths"]]);

  it("a dungeon's name is a link once the slugs are known", async () => {
    await render(<InstanceDropRow drop={drop} slugs={slugs} />);
    expect(screen.getByRole("link", { name: /Blackrock Depths/ })).toBeTruthy();
    expect(dungeonPageHref("blackrock-depths")).toBe("/wow-forever/dungeons/blackrock-depths");
  });

  it("is plain text before they are known", async () => {
    await render(<InstanceDropRow drop={drop} slugs={null} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText(/Blackrock Depths/)).toBeTruthy();
  });

  it("is plain text for a raid, which has no page", async () => {
    await render(<InstanceDropRow drop={{ ...drop, instance: { ...drop.instance, kind: INSTANCE_KIND.raid } }} slugs={slugs} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText(/Blackrock Depths/)).toBeTruthy();
  });
});
