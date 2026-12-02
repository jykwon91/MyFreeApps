import type { Lineup } from "./game";

/** A lineup's side, or "any" for both: what the side filter picks between. */
export type SideFilter = NonNullable<Lineup["side"]>;
