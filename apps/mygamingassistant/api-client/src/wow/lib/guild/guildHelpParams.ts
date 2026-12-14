import { MAX_COST_GOLD } from "../../data/guild/guildHelpConfig";
import type { GuildHelpFilters } from "../../types/guild/guildHelpFilters";
import type { GuildMatchType } from "../../types/guild/guildMatch";

/** URL params used by the guild help tab. */
export const HELP_TYPE_PARAM = "help_type";
export const HELP_FOR_PARAM = "help_for";
export const HELP_BY_PARAM = "help_by";
export const HELP_MODE_PARAM = "help_mode";
export const HELP_MAX_LEVEL_PARAM = "help_l60";
export const HELP_MAX_GOLD_PARAM = "help_max_gold";

function typeParam(params: URLSearchParams): GuildMatchType | "all" {
  const raw = params.get(HELP_TYPE_PARAM);
  if (raw === "enchant" || raw === "gear") return raw;
  return "all";
}

/** A whole number of gold (0 or more) from the URL; anything else reads as no limit. */
function goldParam(params: URLSearchParams): number | null {
  const raw = params.get(HELP_MAX_GOLD_PARAM);
  if (raw === null || !/^\d+$/.test(raw)) return null;
  const gold = Number(raw);
  return gold <= MAX_COST_GOLD ? gold : null;
}

/** The tab's filters from the URL: every type, PvE, everyone, made by anyone when a param is missing. */
export function helpFiltersFromParams(params: URLSearchParams): GuildHelpFilters {
  return {
    type: typeParam(params),
    mode: params.get(HELP_MODE_PARAM) === "pvp" ? "pvp" : "pve",
    forSlug: params.get(HELP_FOR_PARAM) || null,
    bySlug: params.get(HELP_BY_PARAM) || null,
    maxLevelOnly: params.get(HELP_MAX_LEVEL_PARAM) === "1",
    maxCostGold: goldParam(params),
  };
}

function setOrDelete(params: URLSearchParams, key: string, value: string | null): void {
  if (value === null) params.delete(key);
  else params.set(key, value);
}

/** `base` with the help tab's filters written in; defaults leave their param out. */
export function buildHelpParams(base: URLSearchParams, filters: GuildHelpFilters): URLSearchParams {
  const next = new URLSearchParams(base);
  setOrDelete(next, HELP_TYPE_PARAM, filters.type === "all" ? null : filters.type);
  setOrDelete(next, HELP_MODE_PARAM, filters.mode === "pve" ? null : filters.mode);
  setOrDelete(next, HELP_FOR_PARAM, filters.forSlug);
  setOrDelete(next, HELP_BY_PARAM, filters.bySlug);
  setOrDelete(next, HELP_MAX_LEVEL_PARAM, filters.maxLevelOnly ? "1" : null);
  setOrDelete(next, HELP_MAX_GOLD_PARAM, filters.maxCostGold === null ? null : String(filters.maxCostGold));
  return next;
}
