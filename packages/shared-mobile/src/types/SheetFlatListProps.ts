import type { Ref } from "react";
import type { FlatList, FlatListProps } from "react-native";

export type SheetFlatListProps<Item> = FlatListProps<Item> & { ref?: Ref<FlatList<Item>> };
