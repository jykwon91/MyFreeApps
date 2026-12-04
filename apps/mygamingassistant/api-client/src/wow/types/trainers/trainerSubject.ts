import type { WowClassId } from "../../data/classes";
import type { GuideProfession } from "../../data/professions/professionPicker";

/** What a trainers page is about: a class, or a profession. Its id is the page's slug. */
export type TrainerSubject =
  | { kind: "class"; id: WowClassId; label: string }
  | { kind: "profession"; id: GuideProfession; label: string };
