/**
 * `dungeon_info` — one dungeon from the dungeon pages' data, found by name,
 * nickname ("VC", "SM") or one of its bosses, with the World Map's text
 * matching (`searchText`): a name match beats a boss match, closer names first.
 */
import { levelRange } from "../levelRange";
import { ASK_CARD } from "../../../data/ask/askCardKinds";
import { ASK_TOOL } from "../../../data/ask/askTools";
import { FOREVER_DUNGEON_UNKNOWN } from "../../../data/dungeons/dungeonPageConfig";
import type { AskDungeonCard } from "../../../types/ask/askDungeonCard";
import type { AskDungeonMatch } from "../../../types/ask/askDungeonMatch";
import type { AskQueryInput } from "../../../types/ask/askQueryInput";
import type { AskToolData } from "../../../types/ask/askToolData";
import type { AskToolOutcome } from "../../../types/ask/askToolOutcome";
import type { Dungeon } from "../../../types/dungeons/dungeon";
import { matchesAll, nameScore, normalizeText, queryTokens } from "../../../worldMap/searchText";

/** Boss matches rank after every name match. */
const BOSS_MATCH_SCORE = 10;

function matchOf(dungeon: Dungeon, query: string, tokens: readonly string[]): AskDungeonMatch | null {
  const names = [dungeon.name, ...dungeon.aliases].filter((n) => matchesAll(tokens, normalizeText(n)));
  if (names.length) return { dungeon, score: Math.min(...names.map((n) => nameScore(n, query))), boss: null };
  const boss = dungeon.bosses.find((b) => matchesAll(tokens, normalizeText(b.name)));
  return boss === undefined ? null : { dungeon, score: BOSS_MATCH_SCORE + nameScore(boss.name, query), boss: boss.name };
}

export function bestAskDungeonMatch(dungeons: readonly Dungeon[], query: string): AskDungeonMatch | null {
  const tokens = queryTokens(query);
  if (!tokens.length) return null;
  const matches = dungeons.flatMap((d) => matchOf(d, query, tokens) ?? []);
  matches.sort((a, b) => a.score - b.score || a.dungeon.levelMin - b.dungeon.levelMin);
  return matches[0] ?? null;
}

function card(match: AskDungeonMatch): AskDungeonCard {
  const { dungeon } = match;
  return {
    kind: ASK_CARD.dungeon,
    slug: dungeon.slug,
    name: dungeon.name,
    levelMin: dungeon.levelMin,
    levelMax: dungeon.levelMax,
    requiredLevel: dungeon.requiredLevel,
    zones: dungeon.entrances.map((e) => e.zoneName),
    bosses: dungeon.bosses.map((b) => b.name),
    matchedBoss: match.boss,
  };
}

export async function dungeonInfoTool(input: AskQueryInput, data: AskToolData): Promise<AskToolOutcome> {
  const { dungeons } = await data.loadDungeons();
  const match = bestAskDungeonMatch(dungeons, input.query);
  if (match === null) {
    return {
      content: JSON.stringify({ result: null }),
      isError: false,
      card: { kind: ASK_CARD.noResults, tool: ASK_TOOL.dungeonInfo, query: input.query },
    };
  }
  const found = card(match);
  const result = {
    name: found.name,
    levels: levelRange(found.levelMin, found.levelMax),
    lowest_level_to_enter: found.requiredLevel ?? FOREVER_DUNGEON_UNKNOWN.value,
    entrance_zones: found.zones,
    bosses: found.bosses,
    matched_boss: found.matchedBoss,
    ...(match.dungeon.newInForever ? { new_in_forever: true, not_known_yet: FOREVER_DUNGEON_UNKNOWN.facts } : {}),
  };
  return { content: JSON.stringify(result), isError: false, card: found };
}
