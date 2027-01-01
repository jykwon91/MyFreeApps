import type { WowIconFile } from "../../types/icons/wowIconFile";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/** The item, spell and profession icon map, in its own chunk and loaded once (a failed load is tried again next time). */
export const loadWowIconFile = memoizeUntilFailure<WowIconFile>(() => import("./wowIcons.json").then((module) => module.default as WowIconFile));
