export interface FreshnessNote {
  id: "character" | "prices" | "bags" | "log";
  label: string;
  text: string;
  stale: boolean;
}
