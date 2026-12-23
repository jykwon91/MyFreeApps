import type { SimResistSchool } from "./simResistSchool";

/** Which view of the Help tab a link opens and which school's fight, as the phone's route says it. */
export interface ResistRoute {
  /** The Resistance fights view is open (`?help_view=resist`). */
  isResist: boolean;
  /** The school the fight is for; the first school when the link names none or an unknown one. */
  school: SimResistSchool;
  /** What the link named when it isn't a school with a fight, so the screen can say it fell back. */
  unknownSchool: string | null;
}
