import { TALENTS_PATH } from "../../data/talents/talentConfig";
import { writeTalentBuild } from "./talentBuildParams";
import type { WowClassId } from "../../data/classes";
import type { TalentBuild } from "../../types/talents/talentBuild";
import type { TalentOrderEntry } from "../../types/talents/talentOrderEntry";

/**
 * The calculator's address for a build, made from the build alone: the website's own `?b=`/`?lvl=`/`?o=` and nothing
 * the page it is built on carries (a route's class parameter, a one-shot `?talent=`). Share and copy links use it.
 */
export function talentBuildHref(
  classId: WowClassId,
  build: TalentBuild,
  level: number,
  order: readonly TalentOrderEntry[] | null,
): string {
  const query = writeTalentBuild(new URLSearchParams(), build, level, order).toString();
  return query ? `${TALENTS_PATH}/${classId}?${query}` : `${TALENTS_PATH}/${classId}`;
}
