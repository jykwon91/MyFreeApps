import type { AdviceGets } from "./adviceGets";
import type { AdviceGroup } from "./adviceGroup";
import type { AdviceIcon } from "./adviceIcon";
import type { AdviceKind } from "./adviceKind";
import type { AdviceLine } from "./adviceLine";
import type { AdviceLink } from "./adviceLink";
import type { AdviceReplaces } from "./adviceReplaces";
import type { AdviceSource } from "./adviceSource";
import type { ProvenanceTag } from "../provenance/provenanceTag";

/** One thing the character isn't doing and could. Everything but `evidence` and `more` shows without expanding. */
export interface AdviceFlag {
  id: string;
  kind: AdviceKind;
  group: AdviceGroup;
  icon: AdviceIcon;
  title: string;
  why: string;
  gets?: AdviceGets;
  replaces?: AdviceReplaces;
  /** What to do, in order. */
  steps: readonly AdviceLine[];
  /** What we can't vouch for. */
  unconfirmed?: readonly string[];
  /** A long list behind a tap (recipes, raid quests). */
  more?: { title: string; lines: readonly AdviceLine[] };
  evidence: readonly string[];
  links: readonly AdviceLink[];
  sources: readonly AdviceSource[];
  /** What it's worth: copper for "gold", stat score for "power" and "quests", null when it can't be put as a number. */
  value: number | null;
  /** Ranked ahead of bigger numbers in its group (a pre-raid item). */
  first?: boolean;
  /** Where the fact it rests on comes from (a quest reward). */
  proof?: ProvenanceTag;
}
