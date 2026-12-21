/** What an add or remove did: the node's rank and the points left once it went in, or why it was refused. */
export type LegacyChangeResult = { ok: true; rank: number; pointsLeft: number } | { ok: false; block: string };
