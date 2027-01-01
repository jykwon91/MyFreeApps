/**
 * Finding a raid in what a person pastes: its page's link (`…/wow-forever/raids/<id>`, with or without `#groups`),
 * the leader's planner link (only its raid is taken: the planner's key is never read), or the bare id.
 */
import { RAID_GROUPS_ANCHOR } from "../data/raidPage";
import type { RaidLink } from "../types/raidLink";

const HEX_ID = "[0-9a-f]{32}";
const DASHED_ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const ID = `(?:${HEX_ID}|${DASHED_ID})`;
const BARE_ID = new RegExp(`^${ID}$`, "i");
const PAGE_LINK = new RegExp(`/wow-forever/raids/(${ID})(?=[/?#\\s>)]|$)`, "i");
const PLANNER_LINK = new RegExp(`/wow-forever/raids/${ID}/plan(?:\\?[^#\\s]*)?#(?:[^\\s]*&)?k=`, "i");
const GROUPS_ANCHOR = new RegExp(`#${RAID_GROUPS_ANCHOR}(?:$|[&\\s])`);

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

function normalise(id: string): string {
  return id.replace(/-/g, "").toLowerCase();
}
