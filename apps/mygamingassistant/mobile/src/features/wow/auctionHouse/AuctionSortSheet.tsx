import { AUCTION_SORT_OPTIONS } from "@mygamingassistant/api-client/wow/data/auctionSortOptions";
import type { AuctionSort } from "@mygamingassistant/api-client/wow/types/auctionSort";
import { OptionSheet } from "@platform/mobile";
import { AUCTION_MESSAGES } from "../../../constants/wowAuctionHouse";

const OPTIONS = AUCTION_SORT_OPTIONS.map((option) => ({ value: option.id, label: option.label }));

interface AuctionSortSheetProps {
  isOpen: boolean;
  onClose: () => void;
  current: AuctionSort;
  onSelect: (sort: AuctionSort) => void;
}

/** The seven orders the list can have. A pick applies and closes. It opens from the screen, never from the filters sheet. */
export default function AuctionSortSheet({ isOpen, onClose, current, onSelect }: AuctionSortSheetProps) {
  return (
    <OptionSheet
      isOpen={isOpen}
      onClose={onClose}
      onSelect={(value) => {
        const choice = AUCTION_SORT_OPTIONS.find((option) => option.id === value);
        if (choice) onSelect(choice.id);
        onClose();
      }}
      options={OPTIONS}
      title={AUCTION_MESSAGES.sortSheetTitle}
      value={current}
    />
  );
}
