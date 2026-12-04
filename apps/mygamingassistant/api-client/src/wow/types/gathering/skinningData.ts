import type { LeatherBracket } from "./leatherBracket";
import type { SkinnableMob } from "./skinnableMob";
import type { ZonedData } from "./zonedData";

/** What a mob guide loads: every skinnable mob, leather by mob level, and Forever's zones. */
export interface SkinningData extends ZonedData {
  mobs: readonly SkinnableMob[];
  leather: readonly LeatherBracket[];
}
