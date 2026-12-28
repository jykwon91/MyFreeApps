import type { ComponentRef } from "react";
import type { ScrollView } from "react-native";

/** What a ref on a ScrollView holds (scrollTo). */
export type ScrollViewRef = ComponentRef<typeof ScrollView>;
