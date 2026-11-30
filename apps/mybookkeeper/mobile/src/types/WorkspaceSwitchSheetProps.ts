import type { SwitchWorkspaceAction } from "./SwitchWorkspaceAction";

export interface WorkspaceSwitchSheetProps {
  isOpen: boolean;
  onClose: () => void;
  /** How the picked workspace is opened: More also goes Home; the onboarding gate has no screens to leave. */
  switchTo: SwitchWorkspaceAction;
}
