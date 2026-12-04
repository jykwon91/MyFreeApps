import { findClass, WOW_CLASSES } from "@mygamingassistant/api-client/wow/data/classes";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import FilterChipRow from "../../../components/filters/FilterChipRow";
import { CLASS_CHIP_ICON_SIZE } from "../../../constants/classChips";
import GameIcon from "./GameIcon";

const CLASS_OPTIONS = WOW_CLASSES.map((c) => ({ value: c.id, label: c.name }));

interface ClassChipRowProps {
  label: string;
  selected: WowClassId | null;
  /** Picking the selected class again clears it. */
  onSelect: (classId: WowClassId | null) => void;
}

/** One class, or none, picked from chips with their icons. */
export default function ClassChipRow({ label, selected, onSelect }: ClassChipRowProps) {
  return (
    <FilterChipRow
      label={label}
      onToggle={(value) => onSelect(value === selected ? null : (findClass(value)?.id ?? null))}
      options={CLASS_OPTIONS}
      renderIcon={(value) => {
        const id = findClass(value)?.id;
        return <GameIcon icon={id ? classIcon(id) : null} size={CLASS_CHIP_ICON_SIZE} />;
      }}
      selected={selected ? [selected] : []}
    />
  );
}
