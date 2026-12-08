import { FACTION_NAME } from "../factionNames";
import { FACTION, type Faction } from "../../types/worldMap";

/** The sides a quest filter can name, in the order the filters list them. */
export const QUEST_SIDES: readonly Faction[] = [FACTION.alliance, FACTION.horde, FACTION.neutral];

/** The side choices as the filters show them: the side's code and its name. */
export const QUEST_SIDE_OPTIONS: ReadonlyArray<{ value: Faction; label: string }> = QUEST_SIDES.map((value) => ({ value, label: FACTION_NAME[value] }));
