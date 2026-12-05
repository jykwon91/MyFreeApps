import type { CharacterItemDetailKind } from "./characterItemDetailKind";

/** One line of an equipped item's tooltip, below its name and rolled stats. */
export interface CharacterItemDetailLine {
  key: string;
  text: string;
  kind: CharacterItemDetailKind;
  /** Printed at the other end of the line: a weapon's speed beside its damage. */
  aside?: string;
}
