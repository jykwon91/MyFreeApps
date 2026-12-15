import type { SimResistSchool } from "./simResistSchool";

/** What a change does to the member's resistance in a resistance fight's result. */
export interface SimResistanceChange {
  school: SimResistSchool;
  worn: number;
  after: number;
}
