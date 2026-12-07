import PriceCreditClock from "@/games/wow-forever/components/prices/PriceCreditClock";
import type { PriceHouse } from "@mygamingassistant/api-client/wow/types/priceHouse";

interface PriceCreditLineProps {
  house: PriceHouse;
  sourceUpdatedAt: string | null;
  hasPrices: boolean;
}

/**
 * "Prices from Blizzard (PvP · Alliance AH, US) · updated 3 hours ago", with a
 * warning when they're old — or that there are none for that auction house yet.
 * A new snapshot remounts the clock, so its age is never measured against a clock read before it arrived.
 */
export default function PriceCreditLine({ house, sourceUpdatedAt, hasPrices }: PriceCreditLineProps) {
  return <PriceCreditClock key={sourceUpdatedAt ?? "none"} house={house} sourceUpdatedAt={sourceUpdatedAt} hasPrices={hasPrices} />;
}
