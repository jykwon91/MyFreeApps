/** A page value that starts from the selected character and may be typed over. */
export interface CharacterDefaultState {
  /** "Test Character", for the "Use Test Character's" button. */
  characterName: string;
  /** The player typed a value over the character's own. */
  overridden: boolean;
  /** Back to the character's values; null until Blizzard has given them, and the page says nothing about them till then. */
  reset: (() => void) | null;
}
