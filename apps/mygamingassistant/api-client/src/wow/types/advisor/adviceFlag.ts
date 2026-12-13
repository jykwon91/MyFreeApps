import type { AdviceGroup } from "./adviceGroup";
import type { AdviceKind } from "./adviceKind";
import type { AdviceLink } from "./adviceLink";
import type { AdviceSource } from "./adviceSource";
import type { ProvenanceTag } from "../provenance/provenanceTag";

/** One thing the character isn't doing and could. */
export interface AdviceFlag {
  id: string;
  kind: AdviceKind;
  group: AdviceGroup;
  title: string;
  why: string;
  evidence: readonly string[];
  how: readonly string[];
  links: readonly AdviceLink[];
  sources: readonly AdviceSource[];
  /** What it's worth: copper for "gold", stat score for "power" and "quests", null when it can't be put as a number. */
  value: number | null;
  /** Ranked ahead of bigger numbers in its group (a pre-raid item). */
  first?: boolean;
  /** Where the fact it rests on comes from (a quest reward). */
  proof?: ProvenanceTag;
}
