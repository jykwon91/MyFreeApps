/** A filter that is on, as the removable chip under the header shows it. */
export interface ActiveFilterChip {
  kind: "agent" | "utility" | "zone" | "loadout";
  value: string;
  label: string;
}
