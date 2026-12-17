/** A zone where two or more worth-farming herbs grow, so one trip picks them all. */
export interface HerbSharedZone {
  zoneId: number;
  zoneName: string;
  herbs: readonly string[];
}
