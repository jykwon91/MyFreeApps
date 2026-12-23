import type { CalibrateSection } from "@/components/calibrate/CalibrateSideNav";
import type { UseCalibrationDraft } from "@/hooks/useCalibrationDraft";
import type { UseCaptureSnapshot } from "@/hooks/useCaptureSnapshot";
import type { CvMapCalibrationPackage, CvMonitorResolution } from "@/types/desktop";

export interface ActivePanelArgs {
  section: CalibrateSection;
  draftHook: UseCalibrationDraft;
  effectiveDraft: CvMapCalibrationPackage;
  snapshotHook: UseCaptureSnapshot;
  recaptureKey: number;
  detectedResolution: CvMonitorResolution | null;
  availableSlugs: string[];
  backgroundSrc: string | null;
  backgroundIsFallback: boolean;
  pipelineRunning: boolean;
  handleSaveSection: (sec: CalibrateSection) => Promise<void>;
  setSection: (next: CalibrateSection) => void;
  handleStartPipeline: () => Promise<void>;
}
