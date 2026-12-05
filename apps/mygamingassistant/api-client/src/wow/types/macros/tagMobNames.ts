/** The mobs a pasted text names, and what of it the tag macro had to leave behind. */
export interface TagMobNames {
  /** The names that go in the macro. */
  names: string[];
  /** Whether the text names more mobs than the macro takes. */
  hasExtra: boolean;
  /** Whether one of `names` is only the start of a line too long to keep whole. */
  hasCut: boolean;
}
