/** The main way to get a material. */
export const FARM_METHOD = {
  buy: "buy",
  make: "make",
  gather: "gather",
  skin: "skin",
  drops: "drops",
  other: "other",
  unknown: "unknown",
} as const;
export type FarmMethod = (typeof FARM_METHOD)[keyof typeof FARM_METHOD];
