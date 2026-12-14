import foreverTableCheck from "./foreverTableCheck.json";
import { PROVENANCE_DETAIL } from "./provenanceLabels";
import { PROVENANCE } from "../../types/provenance/provenance";
import type { Provenance } from "../../types/provenance/provenance";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";
import type { NoSourceEvidence } from "../../types/provenance/noSourceEvidence";
import type { NoSourceProvenanceTag } from "../../types/provenance/noSourceProvenanceTag";

/**
 * The Forever client tables each "No Forever source" tag stands on. A test (`wowHonestSourceLabels`) fails when one is
 * not in `foreverTableCheck.json`'s `tablesNotFound`, so a tag can't claim an absence nobody looked for.
 */
export const NO_SOURCE_TABLES = {
  loot: ["JournalEncounter", "JournalEncounterItem", "JournalInstance"],
  vendor: ["Vendor", "NPCVendor"],
  trainers: ["TrainerAbility"],
} as const;

/** Every evidence line this module has written: the runtime check that a "No Forever source" tag came from here. */
const WRITTEN_EVIDENCE = new Set<string>();

function evidence(text: string): NoSourceEvidence {
  WRITTEN_EVIDENCE.add(text);
  return text as NoSourceEvidence;
}

/** Whether this detail line was written by this module (from `foreverTableCheck.json`), not typed in or parsed from elsewhere. */
export function isNoSourceEvidence(detail: string | undefined): boolean {
  return detail !== undefined && WRITTEN_EVIDENCE.has(detail);
}

function noSourceTag(tables: readonly string[], extra?: string): NoSourceProvenanceTag {
  const checked = `Forever's game files (build ${foreverTableCheck.build}, checked ${foreverTableCheck.checkedOn}) have no ${tables.join(" or ")} table. Blizzard's Game Data API hasn't been checked.`;
  return Object.freeze({ provenance: PROVENANCE.noSource, detail: evidence(extra ? `${extra} ${checked}` : checked) });
}

/** A kind of fact's own words in front of a shared tag's evidence line. */
export function withNote(tag: NoSourceProvenanceTag, note: string): NoSourceProvenanceTag {
  return Object.freeze({ ...tag, detail: evidence(`${note} ${tag.detail}`) });
}

/** Who drops an item and how often, for dungeon and raid bosses: the Journal tables only ever held boss loot. */
export const NO_SOURCE_LOOT_TAG: NoSourceProvenanceTag = noSourceTag(NO_SOURCE_TABLES.loot);

/** Who sells an item. */
export const NO_SOURCE_VENDOR_TAG: NoSourceProvenanceTag = noSourceTag(NO_SOURCE_TABLES.vendor);

/** Who teaches a profession rank: every Classic trainer for your faction. */
export const NO_SOURCE_TRAINERS_TAG: NoSourceProvenanceTag = noSourceTag(NO_SOURCE_TABLES.trainers, PROVENANCE_DETAIL.classicTrainers);

/**
 * What a badge may show: a tag as it is, unless it says "No Forever source" with a detail this module never wrote
 * (a hand-built or parsed tag that got past the types), which shows as Unconfirmed and says why.
 */
export function checkedProvenanceTag(tag: ProvenanceTag): ProvenanceTag {
  if (tag.provenance !== PROVENANCE.noSource || isNoSourceEvidence(tag.detail)) return tag;
  return { provenance: PROVENANCE.unconfirmed, detail: PROVENANCE_DETAIL.noSourceUnchecked };
}

/** One tag per kind, for the guide's legend, which lists every kind: the "No Forever source" entry is a shared, checked tag. */
export function legendTag(provenance: Provenance): ProvenanceTag {
  return provenance === PROVENANCE.noSource ? NO_SOURCE_LOOT_TAG : { provenance };
}
