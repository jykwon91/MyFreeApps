/** A race filter from the sheet that is on, as the removable chip above the list shows it. */
export interface RaceFilterChip {
  kind: "status" | "changed" | "class";
  value: string;
  label: string;
}
