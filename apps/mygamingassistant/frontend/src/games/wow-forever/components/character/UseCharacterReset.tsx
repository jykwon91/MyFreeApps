import { Button } from "@platform/ui";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import type { CharacterDefaultState } from "@mygamingassistant/api-client/wow/types/character/characterDefaultState";

/** "Use Test Character's": shown only while a typed value is over the selected character's own, and Blizzard has given the character's. */
export default function UseCharacterReset({ state }: { state: CharacterDefaultState | null }) {
  if (!state?.overridden || !state.reset) return null;
  return (
    <Button type="button" variant="secondary" size="sm" onClick={state.reset} className="min-h-[44px] sm:min-h-[36px]">
      {CHARACTER_COPY.resetButton(state.characterName)}
    </Button>
  );
}
