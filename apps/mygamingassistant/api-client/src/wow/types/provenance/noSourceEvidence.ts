declare const noSourceEvidenceBrand: unique symbol;

/**
 * The line that says which Forever tables were checked and found missing. Only `data/provenance/noSourceTags.ts` makes one,
 * from `foreverTableCheck.json`, so no other file can build a "No Forever source" tag: the type has no other way in.
 */
export type NoSourceEvidence = string & { readonly [noSourceEvidenceBrand]: true };
