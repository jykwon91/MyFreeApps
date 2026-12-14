/**
 * Where a fact on a WoW Forever page comes from — the one provenance scale every
 * page uses. Wording is `PROVENANCE_LABEL` / `PROVENANCE_DESCRIPTION`
 * (`data/provenance/provenanceLabels.ts`); the badge is `ProvenanceBadge`.
 * - `seen`: seen in the live game (a dated in-game capture). Server-side facts that
 *   have no Forever table (vendors, trainers, boss loot) can only be `seen`, `noSource` or `unconfirmed`.
 * - `published`: stated by the Forever team (patch notes, an official post).
 * - `client`: read from the Forever game files (the client's own tables).
 * - `classic`: true in Classic Era; Forever may differ. Also the Classic side of a
 *   Classic-vs-Forever comparison.
 * - `noSource`: Classic data for a fact whose Forever client table was asked for and is
 *   missing (`foreverTableCheck.json`). Blizzard's Game Data API hasn't been checked.
 *   If a Forever source may exist and nobody checked, the tag stays `classic`.
 * - `advice`: our own recommendation, not a game fact, so no source can confirm it.
 * - `unconfirmed`: nobody has checked it in Forever yet (beta reports included).
 */
export const PROVENANCE = {
  seen: "seen",
  published: "published",
  client: "client",
  classic: "classic",
  noSource: "noSource",
  advice: "advice",
  unconfirmed: "unconfirmed",
} as const;
export type Provenance = (typeof PROVENANCE)[keyof typeof PROVENANCE];
