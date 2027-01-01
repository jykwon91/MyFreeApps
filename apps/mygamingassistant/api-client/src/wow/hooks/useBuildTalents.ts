import { useMemo } from "react";
import { WARLOCK_TALENT_BUILDS } from "../data/builds/warlockTalentBuilds";
import type { WowClassId } from "../data/classes";
import { talentPlan } from "../lib/builds/talentPlan";
import type { BuildTalentsState } from "../types/builds/buildTalentsState";
import type { PlaystyleId } from "../types/builds/playstyleId";
import { useTalentClass } from "./useTalentClass";

/** The talent build that goes with a playstyle: ours, still loading or failed, or none for this class and playstyle. */
export function useBuildTalents(classId: WowClassId, playstyle: PlaystyleId): BuildTalentsState {
  const preset = WARLOCK_TALENT_BUILDS.find((b) => b.classId === classId && b.playstyleId === playstyle);
  const state = useTalentClass(classId);
  const trees = state.status === "ready" ? state.data.trees : null;
  const plan = useMemo(() => (preset && trees ? talentPlan(preset, trees) : null), [preset, trees]);
  if (!preset) return { status: "none" };
  if (state.status === "loading") return { status: "loading" };
  if (state.status === "error") return { status: "error", retry: state.retry, retrying: state.retrying };
  if (!plan) return { status: "none" };
  return { status: "ready", preset, plan };
}
