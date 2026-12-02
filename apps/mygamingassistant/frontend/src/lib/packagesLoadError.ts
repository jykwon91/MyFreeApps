import { PACKAGES_LOAD_ERROR } from "@/constants/packagesLoadErrors";

/** One message for whatever failed, so the page shows a single Try again button. Null when nothing failed. */
export function packagesLoadError(failed: { gamesFailed: boolean; packagesFailed: boolean }): string | null {
  if (failed.gamesFailed && failed.packagesFailed) return PACKAGES_LOAD_ERROR.both;
  if (failed.gamesFailed) return PACKAGES_LOAD_ERROR.games;
  if (failed.packagesFailed) return PACKAGES_LOAD_ERROR.packages;
  return null;
}
