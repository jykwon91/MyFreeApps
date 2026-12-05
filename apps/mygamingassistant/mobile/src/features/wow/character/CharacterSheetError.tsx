import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { canRetryLookup, characterLookupProblem } from "@mygamingassistant/api-client/wow/lib/character/characterLookupProblem";
import { SectionError } from "@platform/mobile";
import { useNavigation, useRouter, type Href } from "expo-router";
import { CHARACTER_HUB_ROUTE, CHARACTER_MESSAGES } from "../../../constants/wowCharacter";
import { routeBelow } from "../../../utils/routeBelow";

interface CharacterSheetErrorProps {
  error: unknown;
  /** Asks again; left out where nothing was asked. */
  onRetry?: () => PromiseLike<unknown>;
}

/**
 * Why there is no sheet. Where asking again could help, it offers that; for a name Blizzard doesn't have, it goes back
 * to the hub, or puts the hub in this screen's place when the sheet was opened from a link.
 */
export default function CharacterSheetError({ error, onRetry }: CharacterSheetErrorProps) {
  const router = useRouter();
  const navigation = useNavigation();
  const message = characterLookupProblem(error);

  if (onRetry && canRetryLookup(error)) {
    return (
      <SectionError
        message={message}
        onRetry={async () => {
          await onRetry();
        }}
        retryLabel={CHARACTER_MESSAGES.retry}
        retryingLabel={CHARACTER_MESSAGES.retrying}
      />
    );
  }

  function lookUpAnother() {
    if (routeBelow(navigation.getState())?.name === CHARACTER_HUB_ROUTE) router.back();
    else router.replace(CHARACTER_PAGE_PATH as Href);
  }

  return <SectionError message={message} onRetry={lookUpAnother} retryLabel={CHARACTER_MESSAGES.lookUpAnother} />;
}
