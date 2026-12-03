import type { Playstyle } from "@/games/wow-forever/types/builds/playstyle";
import type { PlaystyleId } from "@/games/wow-forever/types/builds/playstyleId";

export const BUILDS_PATH = "/wow-forever/builds";
export const BUILDS_STYLE_STORAGE_KEY = "mga.wowForever.builds.style.v1";
export const BUILDS_STAT_PARAM = "stat";
export const DEFAULT_PLAYSTYLE: PlaystyleId = "survive";

export const PLAYSTYLES: readonly Playstyle[] = [
  {
    id: "survive",
    label: "Tankiest",
    classes: null,
    summary: "Gear that makes you hardest to kill: Stamina first, then armor, with just enough of your class's damage stats to break ties.",
    tradeoff: "You kill things more slowly than with damage gear. A cloth class gets harder to kill, not a true tank.",
    priority: ["Stamina (1 Stamina is about 10 health)", "Armor", "A little of your damage stats"],
  },
  {
    id: "spec",
    label: "My spec",
    classes: null,
    summary: "Gear for your spec's job (damage, tanking or healing), scored the same way as Best gear.",
    tradeoff: "Stamina counts for little at level 60, so you may die faster.",
    priority: ["Pick your spec above; below level 60 one leveling scale is used per class"],
  },
  {
    id: "drain",
    label: "Drain tank",
    classes: ["warlock"],
    summary: "The solo leveling style: keep your health up with Drain Life while your damage-over-time spells do the work.",
    tradeoff: "Slower kills than a Shadow Bolt build, and weak when you're interrupted.",
    priority: ["Stamina", "Shadow spell damage", "Spirit", "Intellect"],
  },
  {
    id: "pvp",
    label: "PvP",
    classes: ["warlock"],
    summary: "For fighting players: enough health to survive being focused, then spell damage and spell hit.",
    tradeoff: "Less damage than a pure damage set. Tick Include PvP gear to add rank and battleground items.",
    priority: ["Stamina", "Spell damage", "Spell hit", "Resistances"],
  },
  {
    id: "stat",
    label: "By stat",
    classes: null,
    summary: "The items with the most of one stat, for every slot you can wear.",
    tradeoff: "Nothing else about an item counts.",
    priority: ["Only the stat you pick"],
  },
];
