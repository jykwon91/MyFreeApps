import { CircleHelp, Hammer, Package, ScrollText, Sparkles, Wrench, type LucideIcon } from "lucide-react";
import type { GameIconKind } from "@mygamingassistant/api-client/wow/types/icons/gameIconKind";

/** What a slot with no art shows instead, by what it stands for. */
export const GAME_ICON_GLYPHS: Readonly<Record<GameIconKind, LucideIcon>> = {
  item: Package,
  spell: Sparkles,
  quest: ScrollText,
  recipe: Hammer,
  profession: Wrench,
  unknown: CircleHelp,
};
