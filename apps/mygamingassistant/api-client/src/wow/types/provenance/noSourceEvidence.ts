declare const noSourceEvidenceBrand: unique symbol;

/**
 * The line that says which Forever tables were checked and found missing. `data/provenance/noSourceTags.ts` makes them from
 * `foreverTableCheck.json`. The brand keeps a hand-written tag from compiling; it is not a proof. A cast, `JSON.parse` or an
 * `Object.assign` can still get a tag past tsc, so a lint rule bans the casts and `checkedProvenanceTag` re-checks at the badge.
 */
export type NoSourceEvidence = string & { readonly [noSourceEvidenceBrand]: true };
