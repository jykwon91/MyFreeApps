import { createContext } from "react";
import type { ComponentRef } from "react";
import type { View } from "react-native";

/** Brings something on the screen back to the top of its scroll. Does nothing outside a scrolling screen. */
export const ScrollBackContext = createContext<(target: ComponentRef<typeof View>) => void>(() => {});
