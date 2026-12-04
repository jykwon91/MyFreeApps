import type { WowStorage } from "./wowStorage";

/** Text kept only for this visit (on the website: this tab). Nothing here throws: blocked storage reads as empty and drops writes. */
export type WowVisitStorage = Pick<WowStorage, "read" | "write" | "remove">;
