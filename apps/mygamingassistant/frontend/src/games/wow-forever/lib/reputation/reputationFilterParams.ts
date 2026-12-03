import {
  DEFAULT_REWARD_SHOW,
  REPUTATION_FACTION_PARAM,
  REPUTATION_SHOW_PARAM,
} from "@/games/wow-forever/data/reputation/reputationConfig";
import type { ReputationFilters } from "@/games/wow-forever/types/reputation/reputationFilters";
import { REWARD_SHOW, type RewardShow } from "@/games/wow-forever/types/reputation/rewardShow";

export const DEFAULT_REPUTATION_FILTERS: ReputationFilters = { show: DEFAULT_REWARD_SHOW, factionId: null };

function show(value: string | null): RewardShow {
  return Object.values(REWARD_SHOW).find((s) => s === value) ?? DEFAULT_REWARD_SHOW;
}

function factionId(value: string | null): number | null {
  if (value === null || !/^\d{1,6}$/.test(value)) return null;
  const n = Number(value);
  return n > 0 ? n : null;
}

/** The filters a URL asks for; anything malformed reads as the default. */
export function parseReputationFilters(params: URLSearchParams): ReputationFilters {
  return { show: show(params.get(REPUTATION_SHOW_PARAM)), factionId: factionId(params.get(REPUTATION_FACTION_PARAM)) };
}

/** `params` with the filters written in; defaults are left out so the plain page has a plain URL. */
export function writeReputationFilters(params: URLSearchParams, filters: ReputationFilters): URLSearchParams {
  const next = new URLSearchParams(params);
  if (filters.show === DEFAULT_REWARD_SHOW) next.delete(REPUTATION_SHOW_PARAM);
  else next.set(REPUTATION_SHOW_PARAM, filters.show);
  if (filters.factionId === null) next.delete(REPUTATION_FACTION_PARAM);
  else next.set(REPUTATION_FACTION_PARAM, String(filters.factionId));
  return next;
}
