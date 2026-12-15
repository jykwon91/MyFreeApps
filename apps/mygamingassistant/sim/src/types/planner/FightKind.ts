import type { HealerFight } from '../../../vendor/simforever/src/simulator';
import type { ResistSchool } from '../resist/ResistSchool';

/** A school's resistance fight (`resist/resistEncounter.ts`). */
export type ResistFightKind = `resist_${ResistSchool}`;

/** The profile's own target, one of the engine's two healer fights, or a resistance fight. */
export type FightKind = 'target' | HealerFight | ResistFightKind;
