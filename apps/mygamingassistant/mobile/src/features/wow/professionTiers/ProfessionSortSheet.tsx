import { sortChoiceId } from "@mygamingassistant/api-client/wow/lib/professionTiers/sortChoiceId";
import type { ProfessionSort } from "@mygamingassistant/api-client/wow/types/professionTiers/professionSort";
import type { ProfessionSortChoice } from "@mygamingassistant/api-client/wow/types/professionTiers/professionSortChoice";
import { OptionSheet } from "@platform/mobile";
import { PROFESSION_MESSAGES } from "../../../constants/wowProfessionTiers";

interface ProfessionSortSheetProps<K extends string> {
  isOpen: boolean;
  onClose: () => void;
  choices: readonly ProfessionSortChoice<K>[];
  current: ProfessionSort<K>;
  onSelect: (sort: ProfessionSort<K>) => void;
}

/** A profession page's orders, each column both ways. A pick applies and closes. It opens from the screen, never from the filters sheet. */
export default function ProfessionSortSheet<K extends string>({ isOpen, onClose, choices, current, onSelect }: ProfessionSortSheetProps<K>) {
  return (
    <OptionSheet
      isOpen={isOpen}
      onClose={onClose}
      onSelect={(value) => {
        const choice = choices.find((each) => each.id === value);
        if (choice) onSelect(choice.sort);
        onClose();
      }}
      options={choices.map((choice) => ({ value: choice.id, label: choice.label }))}
      title={PROFESSION_MESSAGES.sortSheetTitle}
      value={sortChoiceId(current)}
    />
  );
}
