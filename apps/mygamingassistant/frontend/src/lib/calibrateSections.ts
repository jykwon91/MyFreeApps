import type { CalibrateSection } from "@/components/calibrate/CalibrateSideNav";
import type { CalibrationDirty } from "@/lib/calibration";

export const SECTION_VALUES: CalibrateSection[] = ["region", "zones", "dots"];

export function isSection(v: string): v is CalibrateSection {
  return (SECTION_VALUES as string[]).includes(v);
}

/** Display names of the sections with unsaved edits, in rail order. */
export function dirtyNames(d: CalibrationDirty): string[] {
  const out: string[] = [];
  if (d.region) out.push("Region");
  if (d.zones) out.push("Zones");
  if (d.dots) out.push("Dots");
  return out;
}
