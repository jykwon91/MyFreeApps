import { ALL_MACRO_CLASSES } from "@mygamingassistant/api-client/wow/data/macros/macroClassFilter";
import { MACROS_COPY } from "@mygamingassistant/api-client/wow/data/macros/macrosCopy";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { macroClasses } from "@mygamingassistant/api-client/wow/lib/macros/macroCatalog";
import type { MacroClassFilter } from "@mygamingassistant/api-client/wow/types/macros/macroClassFilter";
import { OptionSheet, PickerField, type SheetOption } from "@platform/mobile";
import { useState } from "react";
import { MACRO_CLASS_ICON_SIZE } from "../../../constants/wowMacros";
import GameIcon from "../shared/GameIcon";

const OPTIONS: readonly SheetOption<MacroClassFilter>[] = [
  { value: ALL_MACRO_CLASSES, label: MACROS_COPY.allClasses },
  ...macroClasses().map((c) => ({ value: c.id, label: c.name, leading: <GameIcon icon={classIcon(c.id)} size={MACRO_CLASS_ICON_SIZE} /> })),
];

interface MacroClassFieldProps {
  value: MacroClassFilter;
  onChange: (value: MacroClassFilter) => void;
}

/** Every class's macros, or one class's: a field that shows which and opens the others in a sheet. */
export default function MacroClassField({ value, onChange }: MacroClassFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <PickerField label={MACROS_COPY.classLabel} onPress={() => setIsOpen(true)} valueLabel={OPTIONS.find((each) => each.value === value)?.label ?? MACROS_COPY.allClasses} />
      <OptionSheet
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSelect={(next) => {
          setIsOpen(false);
          onChange(next);
        }}
        options={OPTIONS}
        title={MACROS_COPY.classLabel}
        value={value}
      />
    </>
  );
}
