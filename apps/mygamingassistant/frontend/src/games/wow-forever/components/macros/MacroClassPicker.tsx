import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import { ALL_MACRO_CLASSES } from "@mygamingassistant/api-client/wow/data/macros/macroClassFilter";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { macroClasses } from "@mygamingassistant/api-client/wow/lib/macros/macroCatalog";
import type { MacroClassFilter } from "@mygamingassistant/api-client/wow/types/macros/macroClassFilter";
import type { SegmentedOption } from "@mygamingassistant/api-client/wow/types/segmentedOption";
import { MACROS_COPY } from "@mygamingassistant/api-client/wow/data/macros/macrosCopy";

const OPTIONS: readonly SegmentedOption<MacroClassFilter>[] = [
  { id: ALL_MACRO_CLASSES, label: MACROS_COPY.allClasses },
  ...macroClasses().map((c) => ({ id: c.id, label: c.name, icon: classIcon(c.id) })),
];

interface MacroClassPickerProps {
  value: MacroClassFilter;
  onChange: (value: MacroClassFilter) => void;
}

/** Show every class's macros, or just one class's. */
export default function MacroClassPicker({ value, onChange }: MacroClassPickerProps) {
  return <SegmentedToggle label={MACROS_COPY.classLabel} options={OPTIONS} value={value} onChange={onChange} className="flex flex-wrap" />;
}
