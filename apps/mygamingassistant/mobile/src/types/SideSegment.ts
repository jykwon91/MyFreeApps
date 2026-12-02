import type { SideFilter } from "@mygamingassistant/api-client/types/sideFilter";

/** One choice on the side switch. */
export interface SideSegment {
  value: SideFilter;
  label: string;
}
