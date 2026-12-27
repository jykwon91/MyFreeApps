import { SEGMENT_ROLE, SegmentedControl } from "@platform/mobile";
import { MINIMAP_MESSAGES } from "../../constants/minimap";
import type { MinimapPinMode } from "../../types/MinimapPinMode";
import { parsePinMode, pinModeParam } from "../../utils/minimapPinMode";

interface MinimapPinModeBarProps {
  mode: MinimapPinMode | null;
  onChange: (mode: MinimapPinMode | null) => void;
}

const SEGMENTS = [
  { value: "off", label: MINIMAP_MESSAGES.pinsOff },
  { value: "stand", label: MINIMAP_MESSAGES.pinsStand },
  { value: "target", label: MINIMAP_MESSAGES.pinsTarget },
  { value: "both", label: MINIMAP_MESSAGES.pinsBoth },
] as const;

/** Which ends of the lineups the minimap pins: none, where you stand, where they land, or both. A setting, so the segments read as radios. */
export default function MinimapPinModeBar({ mode, onChange }: MinimapPinModeBarProps) {
  return (
    <SegmentedControl
      accessibilityLabel={MINIMAP_MESSAGES.pinsGroup}
      onChange={(value) => onChange(parsePinMode(value))}
      role={SEGMENT_ROLE.radio}
      segments={SEGMENTS}
      value={pinModeParam(mode)}
    />
  );
}
