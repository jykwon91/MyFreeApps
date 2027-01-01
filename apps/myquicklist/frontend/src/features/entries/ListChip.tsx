import type { ComponentProps } from "react";
import { ChevronDown } from "lucide-react";
import type { EntryChip } from "@myquicklist/api-client/types/entry/entry-chip";
import { CHIP_TONE_CLASSES } from "@/constants/chipToneClasses";
import { CHIP_BUTTON_CLASS } from "@/constants/entryMenu";

interface ListChipProps extends ComponentProps<"button"> {
  chip: EntryChip;
}

/** Where a note is (or "Sorting…"), as the button that opens its move menu. */
export default function ListChip({ chip, className = "", ...buttonProps }: ListChipProps) {
  return (
    <button
      type="button"
      className={`${CHIP_BUTTON_CLASS} ${CHIP_TONE_CLASSES[chip.tone]} disabled:cursor-default ${className}`}
      data-testid="entry-chip"
      {...buttonProps}
    >
      <span>{chip.label}</span>
      <ChevronDown size={14} aria-hidden className="shrink-0 opacity-70" />
    </button>
  );
}
