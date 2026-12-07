import { reportClientError } from "@platform/mobile";
import { Component, type ReactNode } from "react";
import { discardSavedCharacterSheet } from "../../../lib/savedCharacterSheet";

interface SavedSheetBoundaryProps {
  children: ReactNode;
  /** What to draw once the saved sheet turned out unreadable. */
  fallback: ReactNode;
}

/**
 * Around a saved sheet only. A file the sheet can't draw (written in a shape it no longer reads) must not take the
 * screen down while offline: it is reported and removed, and the failure screen shows in its place.
 */
export default class SavedSheetBoundary extends Component<SavedSheetBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    reportClientError({ description: "The saved character sheet couldn't be drawn", error, code: "wow_saved_sheet_unreadable" });
    discardSavedCharacterSheet();
  }

  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
