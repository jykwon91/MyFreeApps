import {
  MAX_TALENT_LEVEL,
  TALENT_BUILD_PARAM,
  TALENT_LEVEL_PARAM,
  TALENT_ORDER_PARAM,
} from "../../data/talents/talentConfig";
import { decodeTalentBuild, decodeTalentLevel, encodeTalentBuild } from "./talentBuildCode";
import { decodeTalentOrder, encodeTalentOrder, isValidOrder } from "./talentOrderCode";
import { emptyBuild, minimumLevel } from "./talentRules";
import type { TalentBuild } from "../../types/talents/talentBuild";
import type { TalentBuildRead } from "../../types/talents/talentBuildRead";
import type { TalentOrderEntry } from "../../types/talents/talentOrderEntry";
import type { TalentTree } from "../../types/talents/talentTree";

/** The build, level and spend order a query names; a `?b=` this class can't have reads as an empty build. */
export function readTalentBuild(params: URLSearchParams, trees: readonly TalentTree[]): TalentBuildRead {
  const code = params.get(TALENT_BUILD_PARAM);
  const decoded = code ? decodeTalentBuild(code, trees) : null;
  const build = decoded ?? emptyBuild(trees);
  const level = Math.max(decodeTalentLevel(params.get(TALENT_LEVEL_PARAM)) ?? MAX_TALENT_LEVEL, minimumLevel(build));

  const orderCode = params.get(TALENT_ORDER_PARAM);
  let order: readonly TalentOrderEntry[] | null = null;
  if (orderCode !== null) {
    const entries = decodeTalentOrder(orderCode, trees);
    if (entries !== null && isValidOrder(entries, trees, build)) {
      order = entries;
    }
    // Invalid or inconsistent order → treat as absent (don't break the page).
  }

  return { build, level, broken: Boolean(code) && decoded === null, order };
}

/** `params` with the build, level and order written (a default level and an empty order are left out). */
export function writeTalentBuild(
  params: URLSearchParams,
  build: TalentBuild,
  level: number,
  order: readonly TalentOrderEntry[] | null,
): URLSearchParams {
  const next = new URLSearchParams(params);
  const code = encodeTalentBuild(build);
  if (code) next.set(TALENT_BUILD_PARAM, code);
  else next.delete(TALENT_BUILD_PARAM);
  if (level === MAX_TALENT_LEVEL) next.delete(TALENT_LEVEL_PARAM);
  else next.set(TALENT_LEVEL_PARAM, String(level));
  if (order !== null && order.length > 0) {
    next.set(TALENT_ORDER_PARAM, encodeTalentOrder(order));
  } else {
    next.delete(TALENT_ORDER_PARAM);
  }
  return next;
}
