import { useNavigation } from "expo-router";
import type { NavigationProp, ParamListBase } from "expo-router/react-navigation";
import { useEffect } from "react";

/**
 * Puts the stack's menu under a screen that was opened without it. A layout's `anchor`
 * only does that for a link that starts the app: one that arrives while the app is
 * running pushes the page alone, and Back would skip the menu.
 */
export function useStackAnchor(anchor: string): void {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  useEffect(() => {
    const state = navigation.getState();
    if (!state || state.routes[0]?.name === anchor) return;
    // The menu goes in without a key: reset gives it one. The open screens keep theirs.
    const menu = { name: anchor } as (typeof state.routes)[number];
    navigation.reset({ ...state, index: state.index + 1, routes: [menu, ...state.routes] });
  }, [anchor, navigation]);
}
