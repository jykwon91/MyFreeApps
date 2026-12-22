/** Who can use a place, as its badges say: a neutral town's or both factions' (`side`), or the other faction's. */
export interface PoiSides {
  side: string | null;
  isOtherFaction: boolean;
}
