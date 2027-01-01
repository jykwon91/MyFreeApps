import type { Advice } from "@mygamingassistant/api-client/wow/types/advisor/advice";
import type { AdviceFlag } from "@mygamingassistant/api-client/wow/types/advisor/adviceFlag";
import type { AdvisorFreshness } from "@mygamingassistant/api-client/wow/types/advisor/advisorFreshness";
import type { PreBisSpot } from "@mygamingassistant/api-client/wow/types/preBis/preBisWay";

const NOW = Date.parse("2026-12-20T12:00:00Z");
const SPOT: PreBisSpot = { zoneId: 12, zoneName: "Elwynn Forest", subzone: "Goldshire", x: 42.1, y: 65.9 };

export function plainFlag(id: string, over: Partial<AdviceFlag> = {}): AdviceFlag {
  return {
    id,
    kind: "cooldown",
    group: "gold",
    icon: { kind: "item", itemId: 3556 },
    title: `Craft ${id}`,
    why: `Why ${id}.`,
    steps: [{ text: `Do ${id}` }],
    evidence: [],
    links: [],
    sources: ["character"],
    value: 1,
    ...over,
  };
}

/** One card with every block the Advisor can show: what you get, what it replaces, steps naming an item, a quest and a recipe, a place, a note, a long list, its basis and links. */
export const FULL_FLAG: AdviceFlag = plainFlag("full", {
  kind: "gear-gap",
  group: "power",
  icon: { kind: "profession", profession: "tailoring" },
  title: "Wear Dread Mage Hat",
  why: "It is 12.5 better than what is in your head slot.",
  proof: { provenance: "client" },
  gets: { label: "You get", itemId: 3556, name: "Dread Mage Hat" },
  replaces: {
    slotLabel: "Head",
    worn: { id: 1155, name: "Rod of the Sleepwalker" },
    changes: [
      { text: "+4 Intellect", better: true },
      { text: "-2 Stamina", better: false },
    ],
    warnings: ["Turns off a set bonus."],
  },
  steps: [
    { text: "Take", refs: [{ kind: "item", id: 3556, name: "Dread Mage Hat", count: 2, note: "from the bank" }] },
    { text: "Learn", refs: [{ kind: "recipe", profession: "tailoring", spell: 2963, name: "Bolt of Linen Cloth" }], spot: SPOT },
    { text: "Hand in", refs: [{ kind: "quest", id: 176, name: "Wanted: Hogger", icon: { kind: "item", itemId: 3556 } }], spot: null },
  ],
  unconfirmed: ["Forever may differ from Classic here."],
  more: { title: "Other recipes (2)", lines: [{ text: "Plain extra line" }, { text: "Second extra line" }] },
  evidence: ["Head: Rod of the Sleepwalker", "Score 12.5 against 8"],
  links: [
    { label: "Best gear", to: "/wow-forever/gear" },
    { label: "Goal planner", to: "/wow-forever/goal-planner" },
    { label: "Shared map view", to: "/wow-forever/map#view=2a" },
  ],
});

export const FRESHNESS: AdvisorFreshness = {
  lastLogin: "2026-12-20T10:00:00Z",
  pricesAt: "2026-12-20T11:00:00Z",
  bagsAt: null,
  logAt: null,
  now: NOW,
};

export function adviceOf(flags: AdviceFlag[], unknowns: Advice["unknowns"] = []): Advice {
  return { flags, unknowns };
}
