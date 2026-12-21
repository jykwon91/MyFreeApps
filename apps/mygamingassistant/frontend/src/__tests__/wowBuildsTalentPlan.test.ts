import { describe, expect, it } from "vitest";
import { WARLOCK_TALENT_BUILDS } from "@mygamingassistant/api-client/wow/data/builds/warlockTalentBuilds";
import { nextTalentPoints } from "@mygamingassistant/api-client/wow/lib/builds/nextTalentPoints";
import { talentPlan } from "@mygamingassistant/api-client/wow/lib/builds/talentPlan";
import { talentPlanLink } from "@mygamingassistant/api-client/wow/lib/builds/talentPlanLink";
import { loadTalentClass } from "@mygamingassistant/api-client/wow/lib/talents/loadTalentClass";
import { decodeTalentBuild } from "@mygamingassistant/api-client/wow/lib/talents/talentBuildCode";
import { decodeTalentOrder, isValidOrder } from "@mygamingassistant/api-client/wow/lib/talents/talentOrderCode";
import { isLegalBuild, totalPoints } from "@mygamingassistant/api-client/wow/lib/talents/talentRules";

describe("suggested talent builds", () => {
  it.each(WARLOCK_TALENT_BUILDS.map((b) => [b.playstyleId, b] as const))("%s spends all 51 points legally", async (_id, preset) => {
    const { trees } = await loadTalentClass(preset.classId);
    const plan = talentPlan(preset, trees);
    expect(plan).not.toBeNull();
    expect(totalPoints(plan!.build)).toBe(51);
    expect(isLegalBuild(trees, plan!.build)).toBe(true);
    expect(plan!.points.map((p) => p.level)).toEqual(Array.from({ length: 51 }, (_, i) => i + 10));
    expect(plan!.points.every((p) => p.icon === trees[p.tree].talents[p.talent].icon)).toBe(true);
    const spent = preset.title.match(/\d+(?= \w)/g)!.map(Number);
    expect(plan!.build.map((tree) => tree.reduce((a, b) => a + b, 0))).toEqual(spent);
  });

  it("links to the calculator with a build and order it accepts", async () => {
    const [preset] = WARLOCK_TALENT_BUILDS;
    const { trees } = await loadTalentClass(preset.classId);
    const link = talentPlanLink(preset.classId, talentPlan(preset, trees)!);
    const params = new URLSearchParams(link.split("?")[1]);
    const build = decodeTalentBuild(params.get("b")!, trees)!;
    expect(isValidOrder(decodeTalentOrder(params.get("o")!, trees)!, trees, build)).toBe(true);
  });

  it("returns null for a talent the trees no longer have", async () => {
    const { trees } = await loadTalentClass("warlock");
    expect(talentPlan({ ...WARLOCK_TALENT_BUILDS[0], steps: [["Not A Talent", 1]] }, trees)).toBeNull();
  });

  it("shows the points from your level on", async () => {
    const { trees } = await loadTalentClass("warlock");
    const { points } = talentPlan(WARLOCK_TALENT_BUILDS[0], trees)!;
    expect(nextTalentPoints(points, null)[0].level).toBe(10);
    expect(nextTalentPoints(points, 5)[0].level).toBe(10);
    expect(nextTalentPoints(points, 30).map((p) => p.level)).toEqual([30, 31, 32, 33, 34]);
    expect(nextTalentPoints(points, 60)).toHaveLength(1);
  });
});
