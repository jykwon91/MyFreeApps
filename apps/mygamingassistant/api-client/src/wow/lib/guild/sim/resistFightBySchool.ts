import type { ResistFight } from "../../../types/guild/sim/resistFight";
import type { ResistFights } from "../../../types/guild/sim/resistFights";
import type { SimResistSchool } from "../../../types/guild/sim/simResistSchool";

/** The fights by their school. */
export function resistFightBySchool(fights: ResistFights): Readonly<Record<SimResistSchool, ResistFight>> {
  return Object.fromEntries(fights.schools.map((fight) => [fight.school, fight])) as Readonly<Record<SimResistSchool, ResistFight>>;
}
