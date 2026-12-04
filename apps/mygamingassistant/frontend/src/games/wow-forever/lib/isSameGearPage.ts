import { BUILDS_PATH } from "@mygamingassistant/api-client/wow/data/builds/playstyles";

function isBuildsPath(pathname: string): boolean {
  return pathname === BUILDS_PATH || pathname.startsWith(`${BUILDS_PATH}/`);
}

/** Best gear is one path; Playstyle builds stays the same page while the playstyle in its path changes. */
export function isSameGearPage(live: string, rendered: string): boolean {
  return live === rendered || (isBuildsPath(live) && isBuildsPath(rendered));
}
