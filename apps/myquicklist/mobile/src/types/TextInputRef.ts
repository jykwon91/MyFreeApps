import type { ComponentRef } from "react";
import type { TextInput } from "react-native";

/** What a ref on a TextInput holds (focus, blur). */
export type TextInputRef = ComponentRef<typeof TextInput>;
