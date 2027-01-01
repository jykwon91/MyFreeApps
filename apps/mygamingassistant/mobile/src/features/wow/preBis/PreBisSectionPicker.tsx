import type { PreBisSection } from "@mygamingassistant/api-client/wow/types/preBis/preBisSection";
import { SegmentedControl } from "@platform/mobile";
import { PRE_BIS_MESSAGES, PRE_BIS_SEGMENTS } from "../../../constants/wowPreBis";

/** Which part of the plan is on the screen: the website scrolls through all four, a phone shows one. The tab says it is selected itself, so no announcement. */
export default function PreBisSectionPicker({ value, onChange }: { value: PreBisSection; onChange: (section: PreBisSection) => void }) {
  return <SegmentedControl accessibilityLabel={PRE_BIS_MESSAGES.sectionsLabel} onChange={onChange} segments={PRE_BIS_SEGMENTS} value={value} />;
}
