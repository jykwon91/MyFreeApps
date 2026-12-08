import type { TalentBlock } from "./talentBlock";

/** What an add or remove did: the talent's rank and the points left once it went in, or why it was refused. */
export type TalentChangeResult = { ok: true; rank: number; pointsLeft: number } | { ok: false; block: TalentBlock };
