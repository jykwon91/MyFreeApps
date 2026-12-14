// Compiled by `npm run typecheck` (tsconfig.test.json), never run. Each `@ts-expect-error` below is a way of writing a
// "No Forever source" tag by hand; if the type system ever accepts one, the directive goes unused and tsc fails.
import { NO_SOURCE_LOOT_TAG, withNote } from "../wow/data/provenance/noSourceTags";
import { PROVENANCE_ORDER } from "../wow/data/provenance/provenanceLabels";
import * as ns from "../wow/types/provenance/provenance";
import type { ProvenanceTag } from "../wow/types/provenance/provenanceTag";

// eslint-disable-next-line prefer-const -- a `let` is what widens in the probe
let a = "no" as const;
// @ts-expect-error a template that adds up to "noSource"
export const fromTemplate: ProvenanceTag = { provenance: `${a}Source` as const };
// @ts-expect-error a shared tag with different words
export const spreadWithNewDetail: ProvenanceTag = { ...NO_SOURCE_LOOT_TAG, detail: "made up" };
// @ts-expect-error the kind read off a shared tag, without its evidence
export const kindOfSharedTag: ProvenanceTag = { provenance: NO_SOURCE_LOOT_TAG.provenance };
// @ts-expect-error a kind picked from the list of kinds
export const fromTheList: ProvenanceTag = { provenance: PROVENANCE_ORDER.find((p) => p.startsWith("no"))! };
// @ts-expect-error through a namespace import
export const throughNamespace: ProvenanceTag = { provenance: ns["PROVENANCE"].noSource };
const { PROVENANCE: P } = ns;
// @ts-expect-error through a destructured alias
export const throughAlias: ProvenanceTag = { provenance: P.noSource };
function suffix<T extends string>(x: T) {
  return `${x}Source` as const;
}
// @ts-expect-error through a generic helper
export const throughHelper: ProvenanceTag = { provenance: suffix("no") };
// @ts-expect-error through a plain literal with a made-up detail
export const literalWithDetail: ProvenanceTag = { provenance: "noSource", detail: "made up" };
// @ts-expect-error withNote takes a No Forever source tag, not a plain one
export const noteOnPlain = withNote({ provenance: "classic", detail: "x" }, "note");

// @ts-expect-error a second unique symbol of the same name is not the brand
export const forgedBrand: ProvenanceTag = { provenance: NO_SOURCE_LOOT_TAG.provenance, detail: Object.assign("made up", { [forgery]: true as const }) };
declare const forgery: unique symbol;

// What is allowed: a shared tag as it is, another kind, and a note put in front of a shared tag.
export const shared: ProvenanceTag = NO_SOURCE_LOOT_TAG;
export const copy: ProvenanceTag = { ...NO_SOURCE_LOOT_TAG };
export const classic: ProvenanceTag = { provenance: "classic", detail: "x" };
export const noted: ProvenanceTag = withNote(NO_SOURCE_LOOT_TAG, "note");
