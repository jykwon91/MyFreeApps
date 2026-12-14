import { describe, expect, it } from "vitest";
import { VALUABLE_QUESTS, VALUABLE_SPELLS } from "../wow/data/advisor/advisorConfig";
import { questFlags } from "../wow/lib/advisor/questFlags";
import { spellIcon } from "../wow/lib/icons/wowIcons";
import { advisorInput } from "./support/advisorFixtures";
import type { QuestDetailSummary } from "../wow/types/advisor/questDetailSummary";

const quests = Object.entries(VALUABLE_QUESTS).flatMap(([classId, list]) => list.map(({ questId }) => [classId, questId] as const));

const step: QuestDetailSummary["step"] = {
  questId: 7631, title: "Dreadsteed of Xoroth", proof: { provenance: "classic", detail: "" }, minLevel: 60, giver: null, objectives: [], turnIn: null, instanceId: null,
};

describe("class quest cards", () => {
  it.each(quests)("has the mount spell's icon for the %s quest %i", (_classId, questId) => {
    expect(spellIcon(VALUABLE_SPELLS[questId])).not.toBeNull();
  });

  it.each([
    ["with its steps", step],
    ["without them", null],
  ])("puts that icon on the card and on the quest's name, %s", (_label, found) => {
    const base = advisorInput();
    const input = { ...base, quests: [{ id: 7631, name: "Dreadsteed of Xoroth" }], questDetails: new Map([[7631, { needs: [], step: found }]]) };
    const flag = questFlags(input).flags.find((f) => f.id === "quest:7631");
    const icon = { kind: "spell", spell: VALUABLE_SPELLS[7631] };
    expect(flag?.icon).toEqual(icon);
    const named = flag?.steps.flatMap((line) => line.refs ?? []).filter((ref) => ref.kind === "quest") ?? [];
    expect(named).toHaveLength(1);
    expect(named[0]).toMatchObject({ icon });
  });
});
