/** One worked-out figure of a rank, ready to show: what it is and its value. */
export interface DownrankFigure {
  key: "total" | "mana" | "perMana" | "perSecond" | "base" | "cast" | "bonus";
  term: string;
  value: string;
}
