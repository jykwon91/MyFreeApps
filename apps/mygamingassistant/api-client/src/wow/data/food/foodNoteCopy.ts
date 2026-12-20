import { PROVENANCE } from "../../types/provenance/provenance";
import type { NoteSegment } from "../../types/shared/noteSegment";

/** Where the picker's numbers come from and what isn't known yet. One note, under the results, on the website and the phone. */
export function foodPickerNoteParagraphs(weightsLabel: string, build: string): NoteSegment[][] {
  return [
    [
      `Food effects are read from the Forever client (build ${build}) and may change. Stat buffs are ranked with ${weightsLabel}. Only one Well Fed buff is active at a time (the Classic rule).`,
    ],
    ["Well Fed from most cooked food also gives +5% XP from kills. What else it needs isn't published. ", { provenance: PROVENANCE.unconfirmed }],
    ["Cooking skill for trainer recipes: ", { provenance: PROVENANCE.classic }, " Recipe skill comes from the Forever recipe items."],
  ];
}

/** Where a food page's vendors, quests and recipe come from. */
export function foodDetailSourcesParagraph(sourcesName: string, build: string): NoteSegment[] {
  return [
    `Vendors, quests, drops and drop chances (${sourcesName}): `,
    { provenance: PROVENANCE.classic },
    ` The recipe, ingredients and effect (build ${build}): `,
    { provenance: PROVENANCE.client },
  ];
}
