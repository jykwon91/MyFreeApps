import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import Activity from "lucide-react-native/icons/activity";
import Backpack from "lucide-react-native/icons/backpack";
import BookOpen from "lucide-react-native/icons/book-open";
import Castle from "lucide-react-native/icons/castle";
import Crosshair from "lucide-react-native/icons/crosshair";
import Flag from "lucide-react-native/icons/flag";
import Gauge from "lucide-react-native/icons/gauge";
import GitCompare from "lucide-react-native/icons/git-compare";
import GraduationCap from "lucide-react-native/icons/graduation-cap";
import Hammer from "lucide-react-native/icons/hammer";
import Library from "lucide-react-native/icons/library";
import NotebookText from "lucide-react-native/icons/notebook-text";
import Medal from "lucide-react-native/icons/medal";
import Package from "lucide-react-native/icons/package";
import PawPrint from "lucide-react-native/icons/paw-print";
import ScrollText from "lucide-react-native/icons/scroll-text";
import Skull from "lucide-react-native/icons/skull";
import Sparkles from "lucide-react-native/icons/sparkles";
import Store from "lucide-react-native/icons/store";
import Terminal from "lucide-react-native/icons/terminal";
import TrendingUp from "lucide-react-native/icons/trending-up";
import Utensils from "lucide-react-native/icons/utensils";
import UserRound from "lucide-react-native/icons/user-round";
import Users from "lucide-react-native/icons/users";
import type { LucideIcon } from "lucide-react-native";

/** The phone's picture for a page, by the registry's `iconName`. Only pages the phone has need one. */
export const WOW_FEATURE_ICONS: Readonly<Partial<Record<GameFeature["iconName"], LucideIcon>>> = { Activity, Backpack, BookOpen, Castle, Crosshair, Flag, Gauge, GitCompare, GraduationCap, Hammer, Library, Medal, NotebookText, Package, PawPrint, ScrollText, Skull, Sparkles, Store, Terminal, TrendingUp, UserRound, Users, Utensils };
