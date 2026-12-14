/** One quest as things to do: who to see, what to collect, where to hand it in. Pure. */
import { QUEST_TARGET_KIND } from "../../types/dungeons/questTargetKind";
import type { AdviceIcon } from "../../types/advisor/adviceIcon";
import type { AdviceLine } from "../../types/advisor/adviceLine";
import type { AdviceRef } from "../../types/advisor/adviceRef";
import type { PreBisQuestStep } from "../../types/preBis/preBisQuestStep";

function pickUp(step: PreBisQuestStep, icon: AdviceIcon | null): AdviceLine {
  const quest: AdviceRef = { kind: "quest", id: step.questId, name: step.title, icon };
  if (!step.giver) return { text: "Who gives this quest isn't in our data.", refs: [quest] };
  const { name, spot, insideDungeon } = step.giver;
  return {
    text: `Talk to ${name}${insideDungeon ? " (inside the dungeon)" : ""} and accept`,
    refs: [quest],
    spot: insideDungeon ? undefined : spot,
  };
}

function goals(step: PreBisQuestStep): AdviceLine[] {
  if (step.objectives.length === 0) return [{ text: "No kill or collect goal in our data: go to the hand-in." }];
  const inside = (flag: boolean) => (flag ? " (inside the dungeon)" : "");
  const items = step.objectives.filter((o) => o.kind === QUEST_TARGET_KIND.item);
  const others = step.objectives.filter((o) => o.kind !== QUEST_TARGET_KIND.item);
  const collect: AdviceLine[] =
    items.length === 0
      ? []
      : [{ text: `Collect${inside(items.some((o) => o.insideDungeon))}`, refs: items.map((o) => ({ kind: "item", id: o.id, name: o.name, count: o.count })) }];
  return [
    ...collect,
    ...others.map((o) => ({
      text: `${o.kind === QUEST_TARGET_KIND.npc ? "Kill or talk to" : "Use"} ${o.name}${o.count > 1 ? ` x${o.count}` : ""}${inside(o.insideDungeon)}`,
    })),
  ];
}

function handIn(step: PreBisQuestStep): AdviceLine {
  if (!step.turnIn) return { text: "Who takes this quest back isn't in our data." };
  const { name, spot } = step.turnIn;
  // The hand-in is often the giver, whose place we do have.
  return { text: `Hand it in to ${name}`, spot: spot ?? (step.giver?.name === name ? step.giver.spot : null) };
}

export function questStepLines(step: PreBisQuestStep, inLog: boolean, icon: AdviceIcon | null = null): AdviceLine[] {
  const start = inLog ? [{ text: "It's in your log", refs: [{ kind: "quest" as const, id: step.questId, name: step.title, icon }] }] : [pickUp(step, icon)];
  return [...start, ...goals(step), handIn(step)];
}

/** A later quest of the line, in one entry. */
export function laterQuestLine(step: PreBisQuestStep, icon: AdviceIcon | null): AdviceLine {
  const items = step.objectives.filter((o) => o.kind === QUEST_TARGET_KIND.item);
  return {
    text: step.instanceId !== null ? "Then (needs a dungeon group)" : "Then",
    refs: [
      { kind: "quest", id: step.questId, name: step.title, icon },
      ...items.map((o): AdviceRef => ({ kind: "item", id: o.id, name: o.name, count: o.count })),
    ],
  };
}
