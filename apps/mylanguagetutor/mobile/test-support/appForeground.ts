import type { AppStateStatus } from "react-native";
import { AppState } from "react-native";

/** Where the phone says the app is. React Native's Jest setup leaves `currentState` a bare mock function, not a state. */
export function setAppState(state: AppStateStatus): void {
  Object.defineProperty(AppState, "currentState", { value: state, writable: true, configurable: true });
}
