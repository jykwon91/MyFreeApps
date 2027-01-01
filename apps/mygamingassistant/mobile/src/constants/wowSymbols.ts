import type { WowSymbolName } from "@mygamingassistant/api-client/wow/types/wowSymbolName";
import Crosshair from "lucide-react-native/icons/crosshair";
import DoorOpen from "lucide-react-native/icons/door-open";
import Flame from "lucide-react-native/icons/flame";
import Flag from "lucide-react-native/icons/flag";
import Gem from "lucide-react-native/icons/gem";
import Ghost from "lucide-react-native/icons/ghost";
import Heart from "lucide-react-native/icons/heart";
import Mountain from "lucide-react-native/icons/mountain";
import Shield from "lucide-react-native/icons/shield";
import Skull from "lucide-react-native/icons/skull";
import Swords from "lucide-react-native/icons/swords";
import Target from "lucide-react-native/icons/target";
import TrendingUp from "lucide-react-native/icons/trending-up";
import Zap from "lucide-react-native/icons/zap";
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
  Crosshair,
  Database,
  DoorOpen,
  Eye,
  Flag,
  Flame,
  Gem,
  Ghost,
  Heart,
  History,
  Lightbulb,
  Megaphone,
  Mountain,
  Shield,
  Skull,
  Swords,
  Target,
  TrendingUp,
  Zap,
};
