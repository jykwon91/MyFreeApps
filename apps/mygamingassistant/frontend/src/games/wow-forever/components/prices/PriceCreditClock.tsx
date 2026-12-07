import { PRICES_OUT_OF_DATE_TEXT } from "@mygamingassistant/api-client/wow/data/prices/priceCopy";
import { useNow } from "@mygamingassistant/api-client/wow/hooks/useNow";
import { priceCreditText } from "@mygamingassistant/api-client/wow/prices/priceCreditText";
import type { PriceHouse } from "@mygamingassistant/api-client/wow/types/priceHouse";

/** "updated 3 hours ago" re-reads the clock this often. */
const CLOCK_MS = 60_000;

interface PriceCreditClockProps {
  house: PriceHouse;
  sourceUpdatedAt: string | null;
  hasPrices: boolean;
}

/** The credit line, aged against a clock that starts when it mounts and ticks every minute. */
export default function PriceCreditClock({ house, sourceUpdatedAt, hasPrices }: PriceCreditClockProps) {
  const now = useNow(CLOCK_MS);
  const { text, old } = priceCreditText(house, sourceUpdatedAt, hasPrices, now);
  return (
    <p>
      {text}
      {old && <span className="text-amber-700 dark:text-amber-400"> · {PRICES_OUT_OF_DATE_TEXT}</span>}
    </p>
  );
}
