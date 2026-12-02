export type LineupPaneKey = "stand" | "aim" | "throw" | "landing";

/** What a pane shows when it has neither a picture nor a clip: a short line, and an optional smaller one under it. */
export interface LineupPaneNote {
  title: string;
  caption: string | null;
}

/** One of a lineup's four beats, as the lineup screen draws it. */
export interface LineupPaneSpec {
  key: LineupPaneKey;
  label: string;
  /** The still: shown alone, or under the clip until it plays or when it can't. */
  imageUrl: string | null;
  clipUrl: string | null;
  isZoomed: boolean;
  /** Set only when there is nothing to show. */
  note: LineupPaneNote | null;
}
