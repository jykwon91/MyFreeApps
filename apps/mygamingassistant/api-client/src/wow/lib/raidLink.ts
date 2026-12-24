/**
 * Finding a raid in what a person pastes: its page's link (`…/wow-forever/raids/<id>`, with or without `#groups`),
 * the leader's planner link (only its raid is taken: the planner's key is never read), or the bare id.
 */
import { RAID_GROUPS_ANCHOR } from "../data/raidPage";

const HEX_ID = "[0-9a-f]{32}";
const DASHED_ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const ID = `(?:${HEX_ID}|${DASHED_ID})`;
const BARE_ID = new RegExp(`^${ID}$`, "i");
const PAGE_LINK = new RegExp(`/wow-forever/raids/(${ID})(?=[/?#]|$)`, "i");
const PLANNER_LINK = new RegExp(`/wow-forever/raids/${ID}/plan(?:\\?[^#\\s]*)?#(?:[^\\s]*&)?k=`, "i");
const NORMAL_ID = new RegExp(`^${HEX_ID}$`);
const GROUPS_ANCHOR = new RegExp(`#${RAID_GROUPS_ANCHOR}(?:$|[&\\s])`);

/** A raid found in pasted text: its id as the page's address carries it, and whether the link pointed at its groups. */
export interface RaidLink {
  webId: string;
  showGroups: boolean;
}

/** The raid in pasted text; null when the text holds none. */
export function raidLinkFromText(text: string): RaidLink | null {
  const trimmed = text.trim();
  if (BARE_ID.test(trimmed)) return { webId: normalise(trimmed), showGroups: false };
  const found = PAGE_LINK.exec(trimmed);
  if (found === null) return null;
  return { webId: normalise(found[1]), showGroups: GROUPS_ANCHOR.test(trimmed) };
}

/** The raid's id as its page uses it (32 lowercase hex), from pasted text; null when the text holds none. */
export function raidWebIdFromText(text: string): string | null {
  return raidLinkFromText(text)?.webId ?? null;
}

/** Whether the text is the leader's group-planner link, which carries a key that must go no further. */
export function isRaidPlannerLink(text: string): boolean {
  return PLANNER_LINK.test(text.trim());
}

/** Whether `webId` is a raid id as the page's address carries it: 32 lowercase hex. */
export function isRaidWebId(webId: string | undefined): webId is string {
  return webId !== undefined && NORMAL_ID.test(webId);
}

function normalise(id: string): string {
  return id.replace(/-/g, "").toLowerCase();
}

/** Whether `url` is an https link: the only kind the phone opens from what the API sends. */
export function isHttpsLink(url: string): boolean {
  return url.startsWith("https://");
}
