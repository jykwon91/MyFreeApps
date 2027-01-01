import { FARM_PARAMS } from "../../data/farm/farmConfig";

/** The page's query string with "only mobs I can farm at my level" turned on or off; every other key stays. */
export function withFarmFits(current: URLSearchParams, next: boolean): URLSearchParams {
  const updated = new URLSearchParams(current);
  if (next) updated.set(FARM_PARAMS.fits, "1");
  else updated.delete(FARM_PARAMS.fits);
  return updated;
}
