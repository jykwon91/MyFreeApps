/** The pieces of a specialization quest sentence, so each app can style them: "Classic quest <title> <detail><from>." */
export interface SpecQuestParts {
  /** “The Art of the Armorsmith”, quoted. */
  title: string;
  /** (skill 200, level 40) */
  detail: string;
  /** " from Grumnus Steelshaper, Ironforge", with its leading space; empty when no giver is known. */
  from: string;
}
