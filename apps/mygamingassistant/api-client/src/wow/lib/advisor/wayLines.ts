/** One way to get an item as things to do, with what about it is only Classic data. Pure. */
import { formatCost } from "../../crafting/matPrices";
import { PRE_BIS_PROOF } from "../../data/preBis/preBisProofTags";
import { professionLabel } from "../itemPages/craftedText";
import { chanceText } from "../preBis/chanceText";
import { materialLines } from "./materialLines";
import { laterQuestLine, questStepLines } from "./questStepLines";
import type { AdviceLine } from "../../types/advisor/adviceLine";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { PreBisWay } from "../../types/preBis/preBisWay";

interface WayAdvice {
  steps: AdviceLine[];
  unconfirmed: string[];
}

export function wayLines(input: AdvisorInput, way: PreBisWay, itemId: number): WayAdvice {
  if (way.kind === "boss") {
    const { instance } = way;
    return {
      steps: [{ text: `Kill ${way.mob} in ${instance.name}${way.raid ? " (a raid)" : ""}: ${chanceText(way.chance)} per kill`, spot: instance.entrance }],
      unconfirmed: [PRE_BIS_PROOF.bossDrop.detail],
    };
  }
  if (way.kind === "quest") {
    const chain = input.plan.chains.get(way.questId) ?? [];
    const [first, ...later] = chain;
    const icon = { kind: "item" as const, itemId };
    const steps = first ? [...questStepLines(first, false, icon), ...later.map((s) => laterQuestLine(s, icon))] : [{ text: `Do the quest "${way.title}": its steps aren't in our data.` }];
    return { steps, unconfirmed: [PRE_BIS_PROOF.questSteps.detail] };
  }
  if (way.kind === "crafted") {
    const { craft } = way;
    return {
      steps: [{ text: `Craft it, or have it crafted: ${professionLabel(craft.profession)} ${craft.skill}` }, ...materialLines(input, craft.reagents)],
      unconfirmed: [],
    };
  }
  if (way.kind === "vendor") return { steps: [{ text: `Buy it from ${way.vendor}`, spot: way.spot }], unconfirmed: [PRE_BIS_PROOF.vendor.detail] };
  if (way.kind === "reputation") {
    const price = way.price !== null ? ` for ${formatCost(way.price)}` : "";
    const vendors = way.vendors.map((v) => ({ text: `Buy it from ${v.name}${price}`, spot: v.spot }));
    return {
      steps: [{ text: `Reach ${way.rank} with ${way.faction}` }, ...(vendors.length > 0 ? vendors : [{ text: "Who sells it isn't in our data." }])],
      unconfirmed: [PRE_BIS_PROOF.vendor.detail],
    };
  }
  if (way.kind === "drop") {
    const from = way.mob ? `Kill ${way.mob}` : `Kill level ${way.levels[0]}-${way.levels[1]} enemies${way.zones.length ? ` in ${way.zones.join(", ")}` : ""}`;
    const chance = way.mob && way.chance !== null ? `: ${chanceText(way.chance)} per kill` : "";
    return { steps: [{ text: `${from}${chance}`, spot: way.spot ?? undefined }], unconfirmed: [PRE_BIS_PROOF.worldDrop.detail] };
  }
  return { steps: [{ text: `Open ${way.names.join(" or ")} to find it` }], unconfirmed: [PRE_BIS_PROOF.container.detail] };
}
