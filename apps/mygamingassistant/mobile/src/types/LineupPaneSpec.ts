export type LineupPaneKey = "stand" | "aim" | "throw" | "landing";

/** What a pane says when it has no picture or clip to show: a short line, and an optional bolder one under it. */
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
  /** Shown when neither the clip nor the still can be. */
  note: LineupPaneNote | null;
}
