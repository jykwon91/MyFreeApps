import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import Activity from "lucide-react-native/icons/activity";
import GraduationCap from "lucide-react-native/icons/graduation-cap";
import PawPrint from "lucide-react-native/icons/paw-print";
import Users from "lucide-react-native/icons/users";
import type { LucideIcon } from "lucide-react-native";

/** The phone's picture for a page, by the registry's `iconName`. Only pages the phone has need one. */
export const WOW_FEATURE_ICONS: Readonly<Partial<Record<GameFeature["iconName"], LucideIcon>>> = { Activity, GraduationCap, PawPrint, Users };
