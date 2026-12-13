/**
 * Decodes a quest from its classic shard and seen overlay into a `DungeonQuest`.
 *
 * Re-uses the `DungeonQuest` type since the data format is identical —
 * the shard columns match `dungeons/classic/dungeonQuests.json` exactly.
 * The `insideDungeon` field on givers and objectives will be `false` for
 * world-only quests; for dungeon quests the detail page can note it.
 */
import { columnIndexes } from "../dungeons/columnIndexes";
import { npcSide, questSideFor, stepGiverName } from "../npcs/npcSides";
import { questEnder } from "../npcs/questEnder";
import { questSharing } from "../dungeons/questSharing";
import { chainSteps, seenStep } from "./chainSteps";
import { classIds, numberOrNull, rows, side, stringOrNull, targetKind } from "./questRowDecode";
import type { QuestPageResult } from "../../types/quests/questPageResult";
import type { QuestChainStep } from "../../types/dungeons/questChainStep";
import type { QuestGiver } from "../../types/dungeons/questGiver";
import type { QuestObjective } from "../../types/dungeons/questObjective";
import type { QuestReward } from "../../types/dungeons/questReward";
import type { QuestDataRow } from "../../types/quests/questDataRow";
import type { QuestDetailFile } from "../../types/quests/questDetailFile";
import type { QuestSeenFile } from "../../types/quests/questSeenFile";
import { FACTION, type WorldZone } from "../../types/worldMap";

const QUEST_COLS = [
  "id", "title", "level", "minLevel", "side", "classes", "givers", "chain", "objectives", "rewards", "choices", "enders", "shareable", "after",
] as const;
const SEEN_COLS = ["title", "level", "minLevel", "objectives", "rewards", "choices", "shareable", "seenOn"] as const;
const STEP_COLS = ["title", "level", "giver"] as const;
const GIVER_COLS = ["kind", "id", "name", "zone", "subzone", "x", "y", "instance"] as const;
const OBJ_COLS = ["kind", "id", "count"] as const;
const TARGET_COLS = ["name", "instance"] as const;

/**
 * Decodes a single quest from the shard and seen overlay.
 * A quest new in Forever has no Classic row; if it's been seen in game it is built from the
 * seen row alone (no givers, chain or enders). Returns `null` when neither source has it.
 */
export function decodeQuestDetail(
  questId: number,
  shard: QuestDetailFile,
  seen: QuestSeenFile,
  zones: ReadonlyMap<number, WorldZone>,
  items: ReadonlyMap<number, { name: string; slot: string }>,
): QuestPageResult | null {
  const doc = shard;
  const col = columnIndexes("questShard", doc.questColumns, QUEST_COLS);
  const seenCol = columnIndexes("questSeen", seen.columns, SEEN_COLS);
  const giverCol = columnIndexes("questShard", doc.giverColumns, GIVER_COLS);
  const objCol = columnIndexes("questShard", doc.objectiveColumns, OBJ_COLS);
  const targetCol = columnIndexes("questShard", doc.targetColumns, TARGET_COLS);
  const stepCol = columnIndexes("questShard", doc.stepColumns, STEP_COLS);

  const row = doc.quests[String(questId)] ?? null;
  const seenRow = seen.quests[String(questId)] ?? null;
  if (!row && !seenRow) return null;

  const target = (key: string): { name: string; instance: number | null } | null => {
    const r = doc.targets[key];
    return r ? { name: String(r[targetCol.name]), instance: numberOrNull(r[targetCol.instance]) } : null;
  };

  let objectiveInstanceId: number | null = null;
  const decodeObjectives = (value: unknown): QuestObjective[] =>
    rows(value).flatMap((o) => {
      const kind = targetKind(o[objCol.kind]);
      const found = kind ? target(`${kind}:${Number(o[objCol.id])}`) : null;
      if (!kind || !found) return [];
      objectiveInstanceId ??= found.instance;
      return [{ kind, id: Number(o[objCol.id]), name: found.name, count: Number(o[objCol.count]), insideDungeon: found.instance !== null }];
    });

  const decodeRewards = (value: unknown): QuestReward[] =>
    rows(value).flatMap(([id, count]) => {
      const item = items.get(Number(id));
      return item ? [{ id: Number(id), name: item.name, count: Number(count) }] : [];
    });

  let dungeonInstanceId: number | null = null;
  const decodeGivers = (value: unknown): QuestGiver[] =>
    rows(value).flatMap((g) => {
      const kind = targetKind(g[giverCol.kind]);
      if (!kind) return [];
      const zoneId = numberOrNull(g[giverCol.zone]);
      const x = numberOrNull(g[giverCol.x]);
      const y = numberOrNull(g[giverCol.y]);
      const place =
        zoneId !== null && x !== null && y !== null
          ? { zoneId, zoneName: zones.get(zoneId)?.name ?? "", subzone: String(g[giverCol.subzone] ?? ""), x, y }
          : null;
      const instanceId = numberOrNull(g[giverCol.instance]);
      const insideDungeon = instanceId !== null;
      if (insideDungeon && dungeonInstanceId === null) dungeonInstanceId = instanceId;
      const id = Number(g[giverCol.id]);
      return [{ kind, id, side: npcSide(kind, id), name: String(g[giverCol.name]), place, insideDungeon }];
    });

  // A line spans shards, so its steps are named from this shard's `steps` table.
  const chainStep = (id: number): QuestChainStep | null => {
    const r = doc.steps[String(id)];
    if (!r) return null;
    const classic = { id, title: String(r[stepCol.title]), level: Number(r[stepCol.level]), giver: stepGiverName(id, stringOrNull(r[stepCol.giver])) };
    return seenStep(classic, seen.quests[String(id)] ?? null, seenCol);
  };

  if (!row) {
    const s = seenRow as QuestDataRow;
    return {
      id: questId,
      title: String(s[seenCol.title]),
      level: Number(s[seenCol.level]),
      minLevel: Number(s[seenCol.minLevel]),
      side: FACTION.neutral,
      classes: [],
      givers: [],
      chain: [],
      after: [],
      ...questSharing(s[seenCol.shareable], null),
      objectives: decodeObjectives(s[seenCol.objectives]),
      rewards: decodeRewards(s[seenCol.rewards]),
      choices: decodeRewards(s[seenCol.choices]),
      enders: [],
      seenOn: String(s[seenCol.seenOn]),
      dungeonInstanceId: null,
      objectiveInstanceId,
    };
  }

  const givers = decodeGivers(row[col.givers]);
  const enders = (Array.isArray(row[col.enders]) ? (row[col.enders] as unknown[]) : []).flatMap((k) => questEnder(String(k), target(String(k))?.name));
  return {
    id: questId,
    title: String(seenRow ? seenRow[seenCol.title] : row[col.title]),
    level: Number(seenRow ? seenRow[seenCol.level] : row[col.level]),
    minLevel: Number(seenRow ? seenRow[seenCol.minLevel] : row[col.minLevel]),
    side: questSideFor(side(row[col.side]), givers, enders),
    classes: classIds(row[col.classes]),
    givers,
    chain: chainSteps(row[col.chain], chainStep),
    after: chainSteps(row[col.after], chainStep),
    ...questSharing(seenRow ? seenRow[seenCol.shareable] : null, row[col.shareable]),
    objectives: decodeObjectives(seenRow ? seenRow[seenCol.objectives] : row[col.objectives]),
    rewards: decodeRewards(seenRow ? seenRow[seenCol.rewards] : row[col.rewards]),
    choices: decodeRewards(seenRow ? seenRow[seenCol.choices] : row[col.choices]),
    enders,
    seenOn: seenRow ? String(seenRow[seenCol.seenOn]) : null,
    dungeonInstanceId,
    objectiveInstanceId,
  };
}
