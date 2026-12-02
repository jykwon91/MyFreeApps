/** A package filter that is on, as the removable chip under the game chips shows it. */
export interface PackageFilterChip {
  kind: "map" | "side";
  value: string;
  label: string;
}
