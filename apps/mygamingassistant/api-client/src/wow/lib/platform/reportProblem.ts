import type { WowProblem } from "../../types/platform/wowProblem";
import { getWowPlatform } from "./wowPlatform";

/** Tells the app a handled failure happened, so it can log or send it. */
export function reportProblem(problem: WowProblem): void {
  getWowPlatform().report(problem);
}
