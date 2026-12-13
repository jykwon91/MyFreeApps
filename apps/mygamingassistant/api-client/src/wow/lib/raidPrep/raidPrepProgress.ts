import type { RaidPrepStage } from "../../types/raidPrep/raidPrepStage";

export const stageProgress = (stage: RaidPrepStage): string | null => (stage.total > 0 ? `${stage.done} / ${stage.total} done` : null);

/** The first stage, in order, with something left to do; null when everything that can be ticked is. */
export function nextStage(stages: readonly RaidPrepStage[]): RaidPrepStage | null {
  return stages.find((stage) => stage.done < stage.total) ?? null;
}

export const countDone = (ids: readonly string[], done: ReadonlySet<string>): number => ids.filter((id) => done.has(id)).length;
