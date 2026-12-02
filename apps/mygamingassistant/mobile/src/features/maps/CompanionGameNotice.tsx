import type { Game } from "@mygamingassistant/api-client/types/game";
import { EmptyState, goBackOr } from "@platform/mobile";
import { MAPS_MESSAGES } from "../../constants/gameBoard";

interface CompanionGameNoticeProps {
  game: Pick<Game, "name"> | undefined;
}

/** A companion game has no maps or lineups on the phone: say so, with a way back to the games. */
export default function CompanionGameNotice({ game }: CompanionGameNoticeProps) {
  return (
    <EmptyState
      action={{ label: MAPS_MESSAGES.backToGames, onPress: () => goBackOr("/") }}
      body={MAPS_MESSAGES.companionBody}
      heading={`${game?.name ?? MAPS_MESSAGES.companionFallbackName} ${MAPS_MESSAGES.companionHeadingSuffix}`}
    />
  );
}
