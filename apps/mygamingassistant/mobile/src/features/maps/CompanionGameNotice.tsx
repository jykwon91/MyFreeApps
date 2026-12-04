import { WOW_FOREVER_SLUG } from "@mygamingassistant/api-client/constants/companionGames";
import type { Game } from "@mygamingassistant/api-client/types/game";
import { EmptyState, goBackOr } from "@platform/mobile";
import { useRouter } from "expo-router";
import { MAPS_MESSAGES } from "../../constants/gameBoard";

interface CompanionGameNoticeProps {
  slug: string;
  game: Pick<Game, "name"> | undefined;
}

/** A link to a companion game's page the app doesn't have: say so, with the way to what it does have. */
export default function CompanionGameNotice({ slug, game }: CompanionGameNoticeProps) {
  const router = useRouter();
  if (slug === WOW_FOREVER_SLUG) {
    return (
      <EmptyState
        action={{ label: MAPS_MESSAGES.openWow, onPress: () => router.replace("/wow-forever") }}
        body={MAPS_MESSAGES.wowPageBody}
        heading={MAPS_MESSAGES.wowPageHeading}
      />
    );
  }
  return (
    <EmptyState
      action={{ label: MAPS_MESSAGES.backToGames, onPress: () => goBackOr("/") }}
      body={MAPS_MESSAGES.companionBody}
      heading={MAPS_MESSAGES.companionHeading(game?.name)}
    />
  );
}
