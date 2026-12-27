/** One lineup's stand or target spot on the minimap, as 0..1 across and down the picture. */
export interface MinimapPin {
  /** The lineup's id and which end, so each pin has its own. */
  key: string;
  lineupId: string;
  kind: "stand" | "target";
  x: number;
  y: number;
  /** What the lineup is called in the list. */
  title: string;
  /** The spot is the middle of the zone, not a place somebody marked. */
  isGuess: boolean;
}
