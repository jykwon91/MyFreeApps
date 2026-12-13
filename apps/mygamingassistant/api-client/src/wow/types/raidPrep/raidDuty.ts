/** Something a class does for the raid. `spells` are names in that class's Forever spellbook. */
export interface RaidDuty {
  key: string;
  text: string;
  spells: readonly string[];
}
