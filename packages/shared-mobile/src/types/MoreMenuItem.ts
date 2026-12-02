import type { Href } from "expo-router";

export interface MoreMenuItem {
  label: string;
  /** The line under the label, for a place whose name alone doesn't say what it is. */
  description?: string;
  /** The app's own screen the row opens. */
  screen: Href;
}
