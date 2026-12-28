import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check } from "lucide-react";
import { MENU_ITEM_FOCUS_CLASS } from "@platform/ui";
import { CONSUME_TAG_LABELS, CONSUME_TAG_ORDER } from "@myquicklist/api-client/constants/consumeTag";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import type { ConsumeTag } from "@myquicklist/api-client/types/entry/consume-tag";
import { CHIP_BUTTON_CLASS, MENU_CONTENT_CLASS, MENU_ROW_CLASS, NO_TAG_VALUE } from "@/constants/entryMenu";
import { toConsumeTag } from "@/utils/toConsumeTag";

interface ConsumeTagPickerProps {
  tag: ConsumeTag | null;
  disabled: boolean;
  onChange: (tag: ConsumeTag | null) => void;
}

/** A watch-and-listen note's tag ("Movie", or "+ Tag" when it has none) and its picker. */
export default function ConsumeTagPicker({ tag, disabled, onChange }: ConsumeTagPickerProps) {
  const label = tag === null ? ENTRY_COPY.addTag : CONSUME_TAG_LABELS[tag];
  const selected = tag === null ? NO_TAG_VALUE : tag;
  const options = [
    ...CONSUME_TAG_ORDER.map((value) => ({ value: value as string, label: CONSUME_TAG_LABELS[value] })),
    { value: NO_TAG_VALUE, label: ENTRY_COPY.noTag },
  ];
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild disabled={disabled}>
        <button
          type="button"
          className={`${CHIP_BUTTON_CLASS} border bg-card text-foreground`}
          aria-label={`${ENTRY_COPY.tagMenuLabel}: ${label}`}
          data-testid="consume-tag"
        >
          {label}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={MENU_CONTENT_CLASS} sideOffset={4} align="start">
          <DropdownMenu.RadioGroup value={selected} onValueChange={(value) => onChange(toConsumeTag(value))}>
            {options.map((option) => (
              <DropdownMenu.RadioItem
                key={option.value}
                value={option.value}
                className={`${MENU_ROW_CLASS} ${MENU_ITEM_FOCUS_CLASS}`}
              >
                <span className="flex w-4 justify-center">
                  <DropdownMenu.ItemIndicator>
                    <Check size={16} aria-hidden />
                  </DropdownMenu.ItemIndicator>
                </span>
                {option.label}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
