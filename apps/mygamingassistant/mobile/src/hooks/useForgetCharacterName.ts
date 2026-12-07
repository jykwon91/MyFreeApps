import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { useCharacterKeeping } from "@mygamingassistant/api-client/wow/hooks/useCharacterKeeping";
import { useToast } from "@platform/mobile";

/** Takes a name off the looked-up list, with a toast that puts it back. */
export function useForgetCharacterName(slug: string, name: string): { isRemembered: boolean; forgetName: () => void } {
  const { showToast } = useToast();
  const { isRemembered, forget, remember } = useCharacterKeeping(slug);
  function forgetName() {
    forget();
    showToast(CHARACTER_COPY.forgot(name), "success", { label: CHARACTER_COPY.undo, onPress: remember });
  }
  return { isRemembered, forgetName };
}
