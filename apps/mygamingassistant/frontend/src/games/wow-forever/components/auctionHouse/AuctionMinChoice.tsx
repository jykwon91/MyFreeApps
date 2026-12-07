import AuctionFilterChips from "@/games/wow-forever/components/auctionHouse/AuctionFilterChips";
import { choiceMinimum, pickedChoice } from "@mygamingassistant/api-client/wow/lib/auctionHouse/minChoice";
import type { AuctionChipOption } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionChipOption";

interface AuctionMinChoiceProps {
  legend: string;
  /** "Any" plus the minimums on offer; each id is the number as text. */
  chips: readonly AuctionChipOption<string>[];
  value: number | null;
  onChange: (value: number | null) => void;
  testId: string;
}

/** "Any / 10+ / 100+": one minimum, picked again to clear. */
export default function AuctionMinChoice({ legend, chips, value, onChange, testId }: AuctionMinChoiceProps) {
  return (
    <AuctionFilterChips
      legend={legend}
      options={chips}
      value={[pickedChoice(value)]}
      onToggle={(id) => onChange(choiceMinimum(id, value))}
      testId={testId}
    />
  );
}
