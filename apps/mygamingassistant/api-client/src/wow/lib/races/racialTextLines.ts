import { RACES_COPY } from "../../data/races/racesCopy";
import { raceClassNames } from "./raceClassNames";
import type { RacialTextLine } from "../../types/races/racialTextLine";
import type { RacialVariant } from "../../types/races/racialVariant";

function versionLabel({ classes }: RacialVariant, isOnly: boolean): string | null {
  if (classes !== null) return raceClassNames(classes);
  return isOnly ? null : RACES_COPY.otherClasses;
}

/** A racial's text: one unlabelled line, or one "Warrior: …" line per class version. */
export function racialTextLines(variants: readonly RacialVariant[]): readonly RacialTextLine[] {
  return variants.map((v) => ({ key: v.classes?.join(",") ?? "all", label: versionLabel(v, variants.length === 1), text: v.text }));
}
