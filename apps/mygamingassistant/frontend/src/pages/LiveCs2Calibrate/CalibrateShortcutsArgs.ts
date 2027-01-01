import type { CalibrateSection } from "@/components/calibrate/CalibrateSideNav";

export interface CalibrateShortcutsArgs {
  section: CalibrateSection;
  shortcutsOpen: boolean;
  setSection: (next: CalibrateSection) => void;
  setShortcutsOpen: (open: boolean) => void;
  onSave: (section: CalibrateSection) => void;
  onUndo: () => void;
  onRedo: () => void;
  onRecapture: () => void;
}
