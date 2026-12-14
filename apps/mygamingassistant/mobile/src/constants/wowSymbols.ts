import type { WowSymbolName } from "@mygamingassistant/api-client/wow/types/wowSymbolName";
import Ban from "lucide-react-native/icons/ban";
import CircleQuestionMark from "lucide-react-native/icons/circle-question-mark";
import Database from "lucide-react-native/icons/database";
import Eye from "lucide-react-native/icons/eye";
import History from "lucide-react-native/icons/history";
import Lightbulb from "lucide-react-native/icons/lightbulb";
import Megaphone from "lucide-react-native/icons/megaphone";
import type { LucideIcon } from "lucide-react-native";

/** The phone's line icon for each name the WoW data uses on a page the phone has. */
export const WOW_SYMBOLS: Readonly<Partial<Record<WowSymbolName, LucideIcon>>> = {
  Ban,
  CircleQuestionMark,
  Database,
  Eye,
  History,
  Lightbulb,
  Megaphone,
};
