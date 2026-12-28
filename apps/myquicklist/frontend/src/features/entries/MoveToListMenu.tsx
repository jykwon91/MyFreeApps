import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, Trash2 } from "lucide-react";
import { MENU_ITEM_FOCUS_CLASS } from "@platform/ui";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import type { EntryChip } from "@myquicklist/api-client/types/entry/entry-chip";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { MENU_CONTENT_CLASS, MENU_ROW_CLASS } from "@/constants/entryMenu";
import ListChip from "./ListChip";

interface MoveToListMenuProps {
  chip: EntryChip;
  lists: readonly QuickList[];
  currentListId: string;
  onMove: (listId: string) => void;
  onDeleteRequest: () => void;
}

/**
 * The chip's menu: every list (the current one checked) and, last, Delete….
 * Radix closes it on Escape or an outside click and puts focus back on the chip.
 */
export default function MoveToListMenu({ chip, lists, currentListId, onMove, onDeleteRequest }: MoveToListMenuProps) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <ListChip chip={chip} aria-label={ENTRY_COPY.moveMenuLabel(chip.label)} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={MENU_CONTENT_CLASS} sideOffset={4} align="start">
          <DropdownMenu.RadioGroup value={currentListId} onValueChange={onMove}>
            {lists.map((list) => (
              <DropdownMenu.RadioItem
                key={list.id}
                value={list.id}
                className={`${MENU_ROW_CLASS} ${MENU_ITEM_FOCUS_CLASS}`}
              >
                <span className="flex w-4 justify-center">
                  <DropdownMenu.ItemIndicator>
                    <Check size={16} aria-hidden />
                  </DropdownMenu.ItemIndicator>
                </span>
                {list.name}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item className={`${MENU_ROW_CLASS} ${MENU_ITEM_FOCUS_CLASS}`} onSelect={onDeleteRequest}>
            <Trash2 size={16} aria-hidden className="w-4" />
            {ENTRY_COPY.delete}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
