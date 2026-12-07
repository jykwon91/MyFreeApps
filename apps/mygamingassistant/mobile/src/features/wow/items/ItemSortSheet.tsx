import { OptionSheet } from "@platform/mobile";
import { ITEM_MESSAGES, ITEM_SORT_CHOICES } from "../../../constants/wowItems";
import type { ItemSortChoice } from "../../../types/ItemSortChoice";
import { itemSortChoiceValue } from "../../../utils/itemSortChoice";

const OPTIONS = ITEM_SORT_CHOICES.map((choice) => ({ value: itemSortChoiceValue(choice), label: choice.label }));

interface ItemSortSheetProps {
  isOpen: boolean;
  onClose: () => void;
  current: ItemSortChoice;
  onSelect: (choice: ItemSortChoice) => void;
}

/** The six orders the list can have. A pick applies and closes. It opens from the screen, never from the filters sheet. */
export default function ItemSortSheet({ isOpen, onClose, current, onSelect }: ItemSortSheetProps) {
  return (
    <OptionSheet
      isOpen={isOpen}
      onClose={onClose}
      onSelect={(value) => {
        const choice = ITEM_SORT_CHOICES.find((each) => itemSortChoiceValue(each) === value);
        if (choice) onSelect(choice);
        onClose();
      }}
      options={OPTIONS}
      title={ITEM_MESSAGES.sortSheetTitle}
      value={itemSortChoiceValue(current)}
    />
  );
}
