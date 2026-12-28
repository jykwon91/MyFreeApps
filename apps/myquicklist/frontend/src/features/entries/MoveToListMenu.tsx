import { useRef } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, RotateCw, Trash2 } from "lucide-react";
import { MENU_ITEM_FOCUS_CLASS } from "@platform/ui";
import { CHIP_COPY, ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import type { EntryChip } from "@myquicklist/api-client/types/entry/entry-chip";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { MENU_CONTENT_CLASS, MENU_ROW_CLASS } from "@/constants/entryMenu";
import ListChip from "./ListChip";

interface MoveToListMenuProps {
  chip: EntryChip;
  /** In sort order, the same on every page. */
  lists: readonly QuickList[];
  currentListId: string;
  /** A note not yet saved can't be moved: the chip is disabled. */
  disabled: boolean;
  onMove: (listId: string, from: HTMLElement | null) => void;
  onDeleteRequest: () => void;
  /** Offered as "Try sorting again" when given (a note still sorting after a minute). */
  onRetry?: () => void;
}

/**
 * The chip's menu: every list (the current one checked), "Try sorting again"
 * for a stalled note, and, last, Delete…. Radix closes it on Escape or an
 * outside click and puts focus back on the chip. Delete… asks only once focus
 * is back on the chip, so the dialog returns focus there (or near it); and if
 * a move took the chip off the page, focus is left to useFocusAfterRemoval.
 */
export default function MoveToListMenu({
  chip,
  lists,
  currentListId,
  disabled,
  onMove,
  onDeleteRequest,
  onRetry,
}: MoveToListMenuProps) {
  const chipRef = useRef<HTMLButtonElement>(null);
  const deleteAsked = useRef(false);

  function handleCloseAutoFocus(event: Event) {
    const chipEl = chipRef.current;
    if (chipEl === null || !chipEl.isConnected) {
      event.preventDefault();
      return;
    }
    if (!deleteAsked.current) return;
    deleteAsked.current = false;
    event.preventDefault();
    chipEl.focus();
    onDeleteRequest();
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild disabled={disabled}>
        <ListChip ref={chipRef} chip={chip} aria-label={ENTRY_COPY.moveMenuLabel(chip.label)} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className={MENU_CONTENT_CLASS}
          sideOffset={4}
          align="start"
          onCloseAutoFocus={handleCloseAutoFocus}
        >
          <DropdownMenu.RadioGroup value={currentListId} onValueChange={(listId) => onMove(listId, chipRef.current)}>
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
          {onRetry === undefined ? null : (
            <DropdownMenu.Item className={`${MENU_ROW_CLASS} ${MENU_ITEM_FOCUS_CLASS}`} onSelect={onRetry}>
              <RotateCw size={16} aria-hidden className="w-4" />
              {CHIP_COPY.trySortingAgain}
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item className={`${MENU_ROW_CLASS} ${MENU_ITEM_FOCUS_CLASS}`} onSelect={() => {
              deleteAsked.current = true;
            }}
          >
            <Trash2 size={16} aria-hidden className="w-4" />
            {ENTRY_COPY.delete}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
