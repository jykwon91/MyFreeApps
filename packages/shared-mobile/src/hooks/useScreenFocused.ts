import { useIsFocused } from "expo-router";

/**
 * True while this screen is the one showing, so background work can pause when it isn't.
 *
 * Read from the navigation state, not from focus events: the first screen shown when a guarded stack swaps the
 * sign-in screen for the app (Stack.Protected) is never sent a focus event, so useFocusEffect would leave it
 * unfocused until the user left it and came back.
 */
export function useScreenFocused(): boolean {
  return useIsFocused();
}
