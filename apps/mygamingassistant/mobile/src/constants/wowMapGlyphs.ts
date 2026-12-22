import type { LucideIcon } from "lucide-react-native";
import Bed from "lucide-react-native/icons/bed";
import Castle from "lucide-react-native/icons/castle";
import Flame from "lucide-react-native/icons/flame";
import Gavel from "lucide-react-native/icons/gavel";
import GraduationCap from "lucide-react-native/icons/graduation-cap";
import Hammer from "lucide-react-native/icons/hammer";
import Landmark from "lucide-react-native/icons/landmark";
import MapPin from "lucide-react-native/icons/map-pin";
import PawPrint from "lucide-react-native/icons/paw-print";
import Plane from "lucide-react-native/icons/plane";
import ScrollText from "lucide-react-native/icons/scroll-text";
import Skull from "lucide-react-native/icons/skull";
import Store from "lucide-react-native/icons/store";
import Swords from "lucide-react-native/icons/swords";
import UserRound from "lucide-react-native/icons/user-round";
import Warehouse from "lucide-react-native/icons/warehouse";
import Wrench from "lucide-react-native/icons/wrench";

/** The picture beside a map place, by its kind (`MapPoi.subkind`): the data has no in-game icon for NPCs. */
export const MAP_POI_GLYPHS: Readonly<Record<string, LucideIcon>> = {
  class_trainer: GraduationCap,
  demon_trainer: Flame,
  pet_trainer: PawPrint,
  profession_trainer: Hammer,
  weapon_master: Swords,
  riding_trainer: Warehouse,
  flight_master: Plane,
  banker: Landmark,
  auctioneer: Gavel,
  innkeeper: Bed,
  stable_master: Warehouse,
  repair: Wrench,
  vendor: Store,
  quest_giver: ScrollText,
  dungeon: Castle,
  raid: Skull,
  creature: UserRound,
};

/** A kind the list above doesn't know. */
export const MAP_POI_FALLBACK_GLYPH: LucideIcon = MapPin;
