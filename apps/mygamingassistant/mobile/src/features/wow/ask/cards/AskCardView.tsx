import { ASK_CARD } from "@mygamingassistant/api-client/wow/data/ask/askCardKinds";
import type { AskCard } from "@mygamingassistant/api-client/wow/types/ask/askCard";
import type { AskToolDataState } from "@mygamingassistant/api-client/wow/types/ask/askToolDataState";
import DungeonCard from "./DungeonCard";
import GoldCard from "./GoldCard";
import ItemsCard from "./ItemsCard";
import MacrosCard from "./MacrosCard";
import NoResultsCard from "./NoResultsCard";
import NpcResultsCard from "./NpcResultsCard";
import PlacesCard from "./PlacesCard";
import PricesCard from "./PricesCard";
import ProfessionCard from "./ProfessionCard";
import RaresCard from "./RaresCard";
import ServerStatusCard from "./ServerStatusCard";
import WhereAreYouCard from "./WhereAreYouCard";

interface AskCardViewProps {
  card: AskCard;
  tools: AskToolDataState;
}

/** One tool call's result, as its card. */
export default function AskCardView({ card, tools }: AskCardViewProps) {
  switch (card.kind) {
    case ASK_CARD.npcs:
      return <NpcResultsCard card={card} />;
    case ASK_CARD.places:
      return <PlacesCard card={card} />;
    case ASK_CARD.items:
      return <ItemsCard card={card} />;
    case ASK_CARD.dungeon:
      return <DungeonCard card={card} />;
    case ASK_CARD.where:
      return <WhereAreYouCard tools={tools} />;
    case ASK_CARD.noResults:
      return <NoResultsCard card={card} />;
    case ASK_CARD.rares:
      return <RaresCard card={card} />;
    case ASK_CARD.profession:
      return <ProfessionCard card={card} />;
    case ASK_CARD.gold:
      return <GoldCard card={card} />;
    case ASK_CARD.macros:
      return <MacrosCard card={card} />;
    case ASK_CARD.prices:
      return <PricesCard card={card} />;
    case ASK_CARD.serverStatus:
      return <ServerStatusCard card={card} />;
  }
}
