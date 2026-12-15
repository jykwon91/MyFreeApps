import data from "./resistFights.json";
import type { ResistFight } from "../../types/guild/sim/resistFight";
import type { ResistFights } from "../../types/guild/sim/resistFights";
import type { SimResistSchool } from "../../types/guild/sim/simResistSchool";

/** The resistance fights the guild sim runs: the same file the sim reads, so the two can't disagree. */
export const RESIST_FIGHTS: ResistFights = data as ResistFights;

export const RESIST_FIGHT_BY_SCHOOL = Object.fromEntries(
  RESIST_FIGHTS.schools.map((fight) => [fight.school, fight]),
) as Readonly<Record<SimResistSchool, ResistFight>>;
