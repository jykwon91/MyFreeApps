import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { useCharacterKeeping } from "@mygamingassistant/api-client/wow/hooks/useCharacterKeeping";
import { useToast } from "@platform/mobile";

/** Takes a name off the looked-up list, with a toast that puts it back where it was. */
export function useForgetCharacterName(slug: string, name: string): { canForget: boolean; forgetName: () => void } {
  const { showToast } = useToast();
  const { canForget, forget } = useCharacterKeeping(slug);
  function forgetName() {
    const undo = forget();
    showToast(CHARACTER_COPY.forgot(name), "success", { label: CHARACTER_COPY.undo, onPress: undo });
  }
  return { canForget, forgetName };
}
