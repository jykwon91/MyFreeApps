import { WRIT_DEALS_ON, WRIT_DEALS_PARAM, WRIT_LOCATION_PARAM } from "../../data/professions/writs/writParams";
import { DEFAULT_WRIT_SORT, WRIT_SORT_KEYS } from "../../data/professions/writs/writSortOptions";
import { WRIT_TIERS } from "../../data/professions/writs/writTiers";
import { searchFromParams, searchToParams } from "../professionTiers/searchFromParams";
import { setOrDeleteParam, sortFromParams, sortToParams, tierFromParams, tierToParams } from "../professionTiers/viewParams";
import type { WritView } from "../../types/writs/writView";

/** The page's filters and order from its link. Every value is checked against an allowlist; anything else reads as "not set". */
export function writViewFromParams(params: URLSearchParams, knownLocations: readonly string[]): WritView {
  const zone = knownLocations.find((l) => l === params.get(WRIT_LOCATION_PARAM)) ?? null;
  return {
    filters: {
      tier: tierFromParams(params, WRIT_TIERS),
      location: zone,
      dealsOnly: params.get(WRIT_DEALS_PARAM) === WRIT_DEALS_ON,
      query: searchFromParams(params),
    },
    sort: sortFromParams(params, WRIT_SORT_KEYS, DEFAULT_WRIT_SORT),
  };
}

/** Writes the view into `params`, leaving out every default. Params that aren't the view's (the house) stay as they are. */
export function writViewToParams(params: URLSearchParams, view: WritView): URLSearchParams {
  tierToParams(params, view.filters.tier);
  setOrDeleteParam(params, WRIT_LOCATION_PARAM, view.filters.location);
  setOrDeleteParam(params, WRIT_DEALS_PARAM, view.filters.dealsOnly ? WRIT_DEALS_ON : null);
  searchToParams(params, view.filters.query);
  sortToParams(params, view.sort, DEFAULT_WRIT_SORT);
  return params;
}
