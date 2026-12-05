/** A rank worth using, and why. */
export interface DownrankSuggestion {
  key: "both" | "mana" | "speed";
  label: string;
  rank: number;
}
