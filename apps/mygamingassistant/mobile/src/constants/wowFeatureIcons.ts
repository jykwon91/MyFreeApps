import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import Activity from "lucide-react-native/icons/activity";
import type { LucideIcon } from "lucide-react-native";

/** The phone's picture for a page, by the registry's `iconName`. Only pages the phone has need one. */
export const WOW_FEATURE_ICONS: Readonly<Partial<Record<GameFeature["iconName"], LucideIcon>>> = { Activity };
