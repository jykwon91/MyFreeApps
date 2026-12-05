import type { ToneName } from "../shared/toneName";

/** The tones a reputation standing can have: none is greyed. */
export type StandingToneName = Exclude<ToneName, "muted">;
