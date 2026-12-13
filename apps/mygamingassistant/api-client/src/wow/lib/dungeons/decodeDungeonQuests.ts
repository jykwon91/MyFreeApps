/**
 * Each dungeon's quests, from the dungeon generator's `dungeons/classic/dungeonQuests.json`
 * (cmangos Classic data, only quests the Forever client has) and
 * `dungeons/dungeonQuestsSeen.json` (what the operator's own Forever client
 * says about the quests it has seen, each with the day — preferred for title,
 * levels, objectives, rewards and sharing).
 */
import { columnIndexes } from "./columnIndexes";
import { npcSide, questSideFor, stepGiverName } from "../npcs/npcSides";
import { questEnder } from "../npcs/questEnder";
import { questSkill, strictestSkill } from "./questSkill";
import { questSharing } from "./questSharing";
import { chainSteps, seenStep } from "../quests/chainSteps";
import { classIds, numberOrNull, rows, side, targetKind } from "../quests/questRowDecode";
import type { DungeonDataFiles } from "../../types/dungeons/dungeonDataFiles";
import type { DungeonQuest } from "../../types/dungeons/dungeonQuest";
import type { LootItemInfo } from "../../types/dungeons/lootItemInfo";
import type { QuestChainStep } from "../../types/dungeons/questChainStep";
import type { QuestEnder } from "../../types/dungeons/questEnder";
import type { QuestGiver } from "../../types/dungeons/questGiver";
import type { QuestPickupStep } from "../../types/dungeons/questPickupStep";
import type { QuestObjective } from "../../types/dungeons/questObjective";
import type { QuestReward } from "../../types/dungeons/questReward";
import type { QuestDataRow } from "../../types/quests/questDataRow";
import type { WorldZone } from "../../types/worldMap";

const QUESTS_FILE = "dungeonQuests.json";
const SEEN_FILE = "dungeonQuestsSeen.json";
const QUEST_COLUMNS = [
  "id", "title", "level", "minLevel", "side", "classes", "skill", "givers", "chain", "objectives", "rewards", "choices", "enders", "shareable", "after",
] as const;
const SEEN_COLUMNS = ["title", "level", "minLevel", "objectives", "rewards", "choices", "shareable", "seenOn"] as const;
const GIVER_COLUMNS = ["kind", "id", "name", "zone", "subzone", "x", "y", "instance"] as const;
const OBJECTIVE_COLUMNS = ["kind", "id", "count"] as const;
const TARGET_COLUMNS = ["name", "instance"] as const;

/** Turns the files into quests per instance; each quest is decoded once and shared between the pages that list it. */
export function decodeDungeonQuests(
  files: Pick<DungeonDataFiles, "quests" | "seenQuests">,
  items: ReadonlyMap<number, LootItemInfo>,
  zones: ReadonlyMap<number, WorldZone>,
): (instanceId: number) => DungeonQuest[] {
  const doc = files.quests;
  const col = columnIndexes(QUESTS_FILE, doc.questColumns, QUEST_COLUMNS);
  const seenCol = columnIndexes(SEEN_FILE, files.seenQuests.columns, SEEN_COLUMNS);
  const giverCol = columnIndexes(QUESTS_FILE, doc.giverColumns, GIVER_COLUMNS);
  const objCol = columnIndexes(QUESTS_FILE, doc.objectiveColumns, OBJECTIVE_COLUMNS);
  const targetCol = columnIndexes(QUESTS_FILE, doc.targetColumns, TARGET_COLUMNS);

  const target = (key: string): { name: string; instance: number | null } | null => {
    const row = doc.targets[key];
    return row ? { name: String(row[targetCol.name]), instance: numberOrNull(row[targetCol.instance]) } : null;
  };

  const objectives = (value: unknown, instanceId: number): QuestObjective[] =>
    rows(value).flatMap((o) => {
      const kind = targetKind(o[objCol.kind]);
      const found = kind ? target(`${kind}:${Number(o[objCol.id])}`) : null;
      if (!kind || !found) return [];
      return [{ kind, id: Number(o[objCol.id]), name: found.name, count: Number(o[objCol.count]), insideDungeon: found.instance === instanceId }];
    });

  // A reward the names file lacks is dropped, never shown nameless.
  const rewards = (value: unknown): QuestReward[] =>
    rows(value).flatMap(([id, count]) => {
      const item = items.get(Number(id));
      return item ? [{ id: Number(id), name: item.name, count: Number(count) }] : [];
    });

  const givers = (value: unknown, instanceId: number): QuestGiver[] =>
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
      const id = Number(g[giverCol.id]);
      return [{ kind, id, side: npcSide(kind, id), name: String(g[giverCol.name]), place, insideDungeon: numberOrNull(g[giverCol.instance]) === instanceId }];
    });

  const enders = (row: QuestDataRow): QuestEnder[] =>
    (Array.isArray(row[col.enders]) ? (row[col.enders] as unknown[]) : []).flatMap((k) => questEnder(String(k), target(String(k))?.name));

  const seen = (id: number): QuestDataRow | null => files.seenQuests.quests[String(id)] ?? null;

  // A step's own row is in this file too (the generator adds every quest in a listed quest's line).
  const chainStep = (id: number): QuestChainStep | null => {
    const row = doc.quests[String(id)];
    if (!row) return null;
    const [giver] = rows(row[col.givers]);
    const classic = { id, title: String(row[col.title]), level: Number(row[col.level]), giver: stepGiverName(id, giver ? String(giver[giverCol.name]) : null) };
    return seenStep(classic, seen(id), seenCol);
  };

  const pickupStep = (id: number, instanceId: number): QuestPickupStep | null => {
    const row = doc.quests[String(id)];
    const step = chainStep(id);
    if (!row || !step) return null;
    const s = seen(id);
    const stepGivers = givers(row[col.givers], instanceId);
    return {
      id,
      title: step.title,
      level: step.level,
      minLevel: Number(s ? s[seenCol.minLevel] : row[col.minLevel]),
      side: questSideFor(side(row[col.side]), stepGivers, enders(row)),
      givers: stepGivers,
    };
  };

  // The hardest profession need of the quest and the quests before it: you can't get past a step you can't take.
  const skill = (row: QuestDataRow): DungeonQuest["skill"] => {
    const before = Array.isArray(row[col.chain]) ? (row[col.chain] as unknown[]) : [];
    const rowsBefore = before.map((stepId) => doc.quests[String(stepId)]).filter((r) => r !== undefined);
    return strictestSkill([row, ...rowsBefore].map((r) => questSkill(r[col.skill])));
  };

  const quest = (id: number, instanceId: number): DungeonQuest[] => {
    const row = doc.quests[String(id)];
    if (!row) return [];
    const s = seen(id);
    const questGivers = givers(row[col.givers], instanceId);
    return [
      {
        id,
        title: String(s ? s[seenCol.title] : row[col.title]),
        level: Number(s ? s[seenCol.level] : row[col.level]),
        minLevel: Number(s ? s[seenCol.minLevel] : row[col.minLevel]),
        side: questSideFor(side(row[col.side]), questGivers, enders(row)),
        classes: classIds(row[col.classes]),
        skill: skill(row),
        givers: questGivers,
        chain: chainSteps(row[col.chain], chainStep),
        pickupSteps: chainSteps(row[col.chain], (stepId) => pickupStep(stepId, instanceId)),
        after: chainSteps(row[col.after], chainStep),
        ...questSharing(s ? s[seenCol.shareable] : null, row[col.shareable]),
        objectives: objectives(s ? s[seenCol.objectives] : row[col.objectives], instanceId),
        rewards: rewards(s ? s[seenCol.rewards] : row[col.rewards]),
        choices: rewards(s ? s[seenCol.choices] : row[col.choices]),
        enders: enders(row),
        seenOn: s ? String(s[seenCol.seenOn]) : null,
      },
    ];
  };

  return (instanceId) => (doc.instances[String(instanceId)] ?? []).flatMap((id) => quest(id, instanceId));
}
