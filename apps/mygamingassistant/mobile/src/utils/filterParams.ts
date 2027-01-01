import type { SideFilter } from "@mygamingassistant/api-client/types/sideFilter";
import { FILTER_PARAM, SLUG_PATTERN } from "../constants/filterParams";
import type { FilterRouteParams } from "../types/FilterRouteParams";
import type { MapBoardFilters } from "../types/MapBoardFilters";

type RawParam = string | string[] | undefined;

const SIDES: readonly SideFilter[] = ["side_a", "side_b"];

function firstValue(param: RawParam): string {
  return (Array.isArray(param) ? param[0] : param) ?? "";
}

export function slugOrNull(param: RawParam): string | null {
  const value = firstValue(param).trim();
  return SLUG_PATTERN.test(value) ? value : null;
}

/** The filters a screen's address names. Anything that isn't a side or a slug is ignored, so a mangled link shows the unfiltered map. */
export function parseFilterParams(params: Partial<Record<keyof FilterRouteParams, RawParam>>): MapBoardFilters {
  const side = SIDES.find((each) => each === firstValue(params[FILTER_PARAM.side]));
  const utilities = firstValue(params[FILTER_PARAM.utilities])
    .split(",")
    .map((slug) => slug.trim())
    .filter((slug) => SLUG_PATTERN.test(slug));
  return {
    side: side ?? "any",
    agent: slugOrNull(params[FILTER_PARAM.agent]) ?? "",
    utilities: [...new Set(utilities)],
    zone: slugOrNull(params[FILTER_PARAM.zone]),
  };
}

/** The address params for some filters; each one that is off is undefined, which removes it from the address. */
export function toRouteParams(filters: MapBoardFilters): FilterRouteParams {
  return {
    side: filters.side === "any" ? undefined : filters.side,
    util: filters.utilities.length ? filters.utilities.join(",") : undefined,
    zone: filters.zone ?? undefined,
    agent: filters.agent || undefined,
  };
}
