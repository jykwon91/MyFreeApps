import { canRetryLookup, characterLookupProblem } from "@mygamingassistant/api-client/wow/lib/character/characterLookupProblem";
import { characterNameFromSlug } from "@mygamingassistant/api-client/wow/lib/character/characterSlug";
import { SectionError, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { CHARACTER_MESSAGES } from "../../../constants/wowCharacter";
import CharacterKeepControls from "./CharacterKeepControls";
import { useLeaveCharacterSheet } from "../../../hooks/useLeaveCharacterSheet";

interface CharacterSheetErrorProps {
  error: unknown;
  /** Asks again; left out where nothing was asked. */
  onRetry?: () => PromiseLike<unknown>;
  /** The name asked for, when it is one: it can be forgotten, or stopped being used, from here. */
  slug?: string;
}

/**
 * Why there is no sheet. Where asking again could help, it offers that; for a name Blizzard doesn't have, it goes back
 * to the hub, or puts the hub in this screen's place when the sheet was opened from a link.
 */
export default function CharacterSheetError({ error, onRetry, slug }: CharacterSheetErrorProps) {
  const { spacing } = useTheme();
  const leave = useLeaveCharacterSheet();
  const message = characterLookupProblem(error);

  if (onRetry && canRetryLookup(error)) {
    return (
      <View style={{ gap: spacing.lg }}>
        <SectionError
          message={message}
          onRetry={async () => {
            await onRetry();
          }}
          retryLabel={CHARACTER_MESSAGES.retry}
          retryingLabel={CHARACTER_MESSAGES.retrying}
        />
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.lg }}>
      <SectionError message={message} onRetry={leave} retryLabel={CHARACTER_MESSAGES.lookUpAnother} />
      {/* Only for a name Blizzard won't ever have: a failure that could pass isn't a reason to give the name up. */}
      {slug && !canRetryLookup(error) ? <CharacterKeepControls name={characterNameFromSlug(slug)} slug={slug} /> : null}
    </View>
  );
}
