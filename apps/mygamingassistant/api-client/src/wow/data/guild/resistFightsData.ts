import data from "./resistFights.json";
import { resistFightBySchool } from "../../lib/guild/sim/resistFightBySchool";
import type { ResistFights } from "../../types/guild/sim/resistFights";

/** The resistance fights the guild sim runs: the same file the sim reads, so the two can't disagree. */
export const RESIST_FIGHTS: ResistFights = data as ResistFights;

export const RESIST_FIGHT_BY_SCHOOL = resistFightBySchool(RESIST_FIGHTS);
