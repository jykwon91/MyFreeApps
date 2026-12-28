import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { FlatList } from "react-native";

/** What a ref on a FlatList of notes holds (scrollToOffset). */
export type EntryListRef = FlatList<Entry>;
