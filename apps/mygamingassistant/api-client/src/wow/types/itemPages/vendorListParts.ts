import type { VendorSpot } from "../recipeSources";

export interface VendorListParts {
  /** The vendors you can buy from that are listed now. */
  shown: VendorSpot[];
  /** What "Show N more" adds; 0 when it isn't offered. */
  showMore: number;
  /** After "Show more": vendors beyond `VENDORS_MAX`, which aren't listed. */
  notListed: number;
  hasLimited: boolean;
  /** The other faction's vendors, which you can't buy from. */
  other: VendorSpot[];
  otherName: string;
  /** "vendor" or "vendors". */
  otherNoun: string;
}
