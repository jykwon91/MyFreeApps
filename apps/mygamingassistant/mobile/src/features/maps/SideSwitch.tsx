import { SEGMENT_ROLE, SegmentedControl } from "@platform/mobile";
import type { SideFilter } from "@mygamingassistant/api-client/types/sideFilter";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";
import type { SideSegment } from "../../types/SideSegment";

interface SideSwitchProps {
  segments: readonly SideSegment[];
  value: SideFilter;
  onChange: (side: SideFilter) => void;
}

/** Which side's lineups to show: the first, the second, or both. A setting, so the segments read as radios. */
export default function SideSwitch({ segments, value, onChange }: SideSwitchProps) {
  return <SegmentedControl accessibilityLabel={MAP_BOARD_MESSAGES.sideFilter} onChange={onChange} role={SEGMENT_ROLE.radio} segments={segments} value={value} />;
}
