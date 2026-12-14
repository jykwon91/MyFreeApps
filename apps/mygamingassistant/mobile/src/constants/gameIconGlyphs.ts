import type { GameIconKind } from "@mygamingassistant/api-client/wow/types/icons/gameIconKind";
import type { LucideIcon } from "lucide-react-native";
import CircleHelp from "lucide-react-native/icons/circle-question-mark";
import Hammer from "lucide-react-native/icons/hammer";
import Package from "lucide-react-native/icons/package";
import ScrollText from "lucide-react-native/icons/scroll-text";
import Sparkles from "lucide-react-native/icons/sparkles";
import Wrench from "lucide-react-native/icons/wrench";

/** What a slot with no art shows instead, by what it stands for. */
export const GAME_ICON_GLYPHS: Readonly<Record<GameIconKind, LucideIcon>> = {
  item: Package,
  spell: Sparkles,
  quest: ScrollText,
  recipe: Hammer,
  profession: Wrench,
  unknown: CircleHelp,
};
