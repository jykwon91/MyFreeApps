/**
 * No page sends a player to the other side's NPC: every class and faction, over
 * every quest in the Classic data. The independent check is the World Map's own
 * giver layer, whose side column the map generator writes.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { WOW_CLASSES } from "@mygamingassistant/api-client/wow/data/classes";
import gearSources from "@mygamingassistant/api-client/wow/data/gear/classic/gearSources.json";
import npcSides from "@mygamingassistant/api-client/wow/data/quests/classic/npcSides.json";
import dungeonQuests from "@mygamingassistant/api-client/wow/data/dungeons/classic/dungeonQuests.json";
import worldQuests from "@mygamingassistant/api-client/wow/data/worldMap/classic/classicQuests.json";
import { CLASSIC_QUEST_SHARDS } from "@mygamingassistant/api-client/wow/data/quests/questShards";
import { createSourceLookup, type RawSourcesFile } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import { loadDungeons } from "@mygamingassistant/api-client/wow/lib/dungeons/loadDungeons";
import { questLines } from "@mygamingassistant/api-client/wow/lib/dungeons/questLines";
import { turnInSpots } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/turnInSpots";
import { npcFor, npcSide, servesSide, stepGiverName } from "@mygamingassistant/api-client/wow/lib/npcs/npcSides";
import { preBisQuestStep } from "@mygamingassistant/api-client/wow/lib/preBis/preBisQuestSteps";
import { loadQuestDetail } from "@mygamingassistant/api-client/wow/lib/quests/loadQuestDetail";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { QuestPageResult } from "@mygamingassistant/api-client/wow/types/quests/questPageResult";
import { FACTION, type PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

const PLAYER_SIDES: readonly PlayerFaction[] = [FACTION.alliance, FACTION.horde];
const otherSide = (faction: PlayerFaction) => (faction === FACTION.alliance ? FACTION.horde : FACTION.alliance);
const mapSide = new Map(worldQuests.givers.map((row) => [`${row[1]}:${row[2]}`, String(row[9])]));
/** Every "npc:988" the file lists, with its side. */
function listed(): Map<string, string> {
  return new Map(
    (["npc", "object"] as const).flatMap((kind) =>
      Object.entries(npcSides[kind]).flatMap(([side, ids]) => ids.map((id) => [`${kind}:${id}`, side] as const)),
    ),
  );
}
const proof = { provenance: PROVENANCE.classic, detail: "" };

let quests: QuestPageResult[] = [];

beforeAll(async () => {
  const shards = await Promise.all(Object.values(CLASSIC_QUEST_SHARDS).map((load) => load()));
  const ids = shards.flatMap((shard) => Object.keys(shard.quests).map(Number));
  quests = (await Promise.all(ids.map(async (id) => (await loadQuestDetail(id)).quest))).filter((q): q is QuestPageResult => q !== null);
}, 60_000);

describe("NPC sides", () => {
  it("agrees with the World Map's giver layer", () => {
    const differing = [...listed()].filter(([key, side]) => mapSide.has(key) && mapSide.get(key) !== side);
    expect(differing).toEqual([]);
  });

  it("covers every giver and ender the quest data names", async () => {
    const docs = [...(await Promise.all(Object.values(CLASSIC_QUEST_SHARDS).map((load) => load()))), dungeonQuests];
    const sides = listed();
    const missing = docs.flatMap((doc) =>
      Object.values(doc.quests as Record<string, unknown[]>).flatMap((row) => {
        const givers = row[doc.questColumns.indexOf("givers")] as unknown[][];
        const keys = [...givers.map((g) => `${g[0]}:${g[1]}`), ...(row[doc.questColumns.indexOf("enders")] as string[])];
        return keys.filter((key) => !key.startsWith("item:") && !sides.has(key));
      }),
    );
    expect(missing, "run: python -m scripts.wow_npc_sides.build").toEqual([]);
  });

  it("names Alliance warlocks a Stormwind giver for An Imp's Request, Horde ones Kartosh", async () => {
    const { quest } = await loadQuestDetail(8419);
    if (!quest) throw new Error("no quest 8419");
    expect(preBisQuestStep(quest, FACTION.alliance, () => null, proof).giver?.name).toBe("Demisette Cloyce");
    expect(preBisQuestStep(quest, FACTION.horde, () => null, proof).giver?.name).toBe("Kartosh");
    expect(stepGiverName(8419, "Kartosh")).toBe("Demisette Cloyce (Alliance) or Kartosh (Horde)");
  });
});

describe("every class and faction", () => {
  it.each(PLAYER_SIDES.flatMap((faction) => WOW_CLASSES.map((c) => [faction, c.id] as const)))(
    "%s %s is never sent to the other side's quest NPC",
    (faction, classId) => {
      const wrong: string[] = [];
      for (const quest of quests) {
        if (quest.side === otherSide(faction)) continue;
        if (quest.classes.length > 0 && !quest.classes.includes(classId)) continue;
        const step = preBisQuestStep(quest, faction, () => null, proof);
        for (const [role, npcs, named] of [["giver", quest.givers, step.giver], ["turn-in", quest.enders, step.turnIn]] as const) {
          // A quest open to this side must have someone of this side, not just a gap.
          const usable = npcs.filter((n) => servesSide(n, faction));
          if ((npcs.length > 0 && !named) || usable.some((n) => n.name === named?.name) !== Boolean(named)) {
            wrong.push(`${quest.id} ${quest.title}: ${role} ${named?.name ?? "none"}`);
          }
        }
      }
      expect(wrong).toEqual([]);
    },
  );

  it.each(PLAYER_SIDES)("dungeon quest lines name only %s's givers", async (faction) => {
    const { dungeons } = await loadDungeons();
    const wrong = dungeons.flatMap((dungeon) =>
      questLines(dungeon.quests, faction).flatMap((line) =>
        line.steps.filter((s) => s.giver && !servesSide(s.giver, faction)).map((s) => `${s.id} ${s.giver?.name}`),
      ),
    );
    expect(wrong).toEqual([]);
  });

  it("turns a one-sided quest in only to its own side", async () => {
    const shards = await Promise.all(Object.values(CLASSIC_QUEST_SHARDS).map((load) => load()));
    const spots = turnInSpots(shards, new Map(Array.from({ length: 3000 }, (_, id) => [id, "zone"])));
    const wrong = quests.flatMap((quest) =>
      PLAYER_SIDES.filter((f) => quest.side !== otherSide(f) && spots.has(quest.id) && !npcFor(quest.enders, f)).map((f) => `${quest.id} ${f}`),
    );
    expect(wrong).toEqual([]);
  });
});

describe("quests in the item, food and crafting sources", () => {
  const files = import.meta.glob<RawSourcesFile>(
    [
      "../../../api-client/src/wow/data/food/classic/recipeSources.json",
      "../../../api-client/src/wow/data/items/pages/classic/*.json",
      "../../../api-client/src/wow/data/professions/**/classic/*ources*.json",
    ],
    { eager: true, import: "default" },
  );

  it("always have a giver of the player's side, or aren't offered to that side", () => {
    const wrong: string[] = [];
    let checked = 0;
    for (const [path, file] of Object.entries(files)) {
      if (!file.quests) continue;
      const lookup = createSourceLookup({ ...file, recipes: {}, reagents: {} });
      for (const id of Object.keys(file.quests).map(Number)) {
        const quest = lookup.quest(id);
        if (!quest || quest.givers.length === 0) continue;
        checked += 1;
        for (const faction of PLAYER_SIDES) {
          if (quest.side !== otherSide(faction) && !npcFor(quest.givers, faction)) wrong.push(`${path} ${id} ${faction}`);
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(wrong).toEqual([]);
  });

  it("knows the side of a giver new pages look up by id", () => {
    expect(npcSide("npc", 988)).toBe(FACTION.horde);
    expect(npcSide("npc", 461)).toBe(FACTION.alliance);
  });
});

it("lists a gear quest reward only for a side that can talk to the quest's NPCs", async () => {
  const sideById = new Map(quests.map((q) => [q.id, q.side]));
  const shards = await Promise.all(Object.values(CLASSIC_QUEST_SHARDS).map((load) => load()));
  // "itemId:title" -> the sides of every quest of that title that rewards the item.
  const sides = new Map<string, Set<string>>();
  for (const shard of shards) {
    for (const [id, row] of Object.entries(shard.quests)) {
      const cell = (column: string) => (row as unknown[])[shard.questColumns.indexOf(column)];
      for (const [itemId] of [...(cell("rewards") as [string, number][]), ...(cell("choices") as [string, number][])]) {
        const key = `${itemId}:${String(cell("title"))}`;
        sides.set(key, (sides.get(key) ?? new Set<string>()).add(String(sideById.get(Number(id)))));
      }
    }
  }
  let checked = 0;
  const wrong = Object.entries(gearSources.quests).flatMap(([itemId, rows]) =>
    rows.flatMap(([title, , , side]) => {
      const open = sides.get(`${itemId}:${String(title)}`);
      if (open === undefined) return [];
      checked += 1;
      const fits = side === "N" ? open.has("N") || open.size === 2 : open.has("N") || open.has(String(side));
      return fits ? [] : [`${itemId} ${String(title)} listed ${String(side)}`];
    }),
  );
  expect(checked).toBeGreaterThan(500);
  expect(wrong).toEqual([]);
});
