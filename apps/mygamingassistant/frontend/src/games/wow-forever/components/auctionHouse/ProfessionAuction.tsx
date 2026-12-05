import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import AuctionResultsSkeleton from "@/games/wow-forever/components/auctionHouse/AuctionResultsSkeleton";
import ProfessionAuctionReady from "@/games/wow-forever/components/auctionHouse/ProfessionAuctionReady";
import { useCraftingData } from "@mygamingassistant/api-client/wow/hooks/useCraftingData";
import type { ProfessionAuctionProps } from "@mygamingassistant/api-client/wow/types/auctionHouse/professionAuctionProps";

/** The Auction house narrowed to one profession: its materials, or one recipe's. Loads the profession's recipes first. */
export default function ProfessionAuction(props: ProfessionAuctionProps) {
  const state = useCraftingData(props.profession);
  if (state.status === LOAD_STATUS.loading) return <AuctionResultsSkeleton />;
  if (state.status === LOAD_STATUS.error) {
    return <LoadErrorRetry message={`Couldn't load the ${props.professionLabel} recipes.`} onRetry={state.retry} retrying={state.retrying} />;
  }
  return <ProfessionAuctionReady {...props} data={state.data} />;
}
