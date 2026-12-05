import { ALL_MACRO_CLASSES } from "@mygamingassistant/api-client/wow/data/macros/macroClassFilter";
import { MACROS_COPY } from "@mygamingassistant/api-client/wow/data/macros/macrosCopy";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { macroClasses } from "@mygamingassistant/api-client/wow/lib/macros/macroCatalog";
import type { MacroClassFilter } from "@mygamingassistant/api-client/wow/types/macros/macroClassFilter";
import type { SheetOption } from "@platform/mobile";
import { OPTION_CLASS_ICON_SIZE } from "../../../constants/classChips";
import GameIcon from "../shared/GameIcon";
import OptionPickerField from "../shared/OptionPickerField";

const OPTIONS: readonly SheetOption<MacroClassFilter>[] = [
  { value: ALL_MACRO_CLASSES, label: MACROS_COPY.allClasses },
  ...macroClasses().map((c) => ({ value: c.id, label: c.name, leading: <GameIcon icon={classIcon(c.id)} size={OPTION_CLASS_ICON_SIZE} /> })),
];

interface MacroClassFieldProps {
  value: MacroClassFilter;
  onChange: (value: MacroClassFilter) => void;
}

/** Every class's macros, or one class's: a field that shows which and opens the others in a sheet. */
export default function MacroClassField({ value, onChange }: MacroClassFieldProps) {
  return <OptionPickerField label={MACROS_COPY.classLabel} onChange={onChange} options={OPTIONS} value={value} />;
}
