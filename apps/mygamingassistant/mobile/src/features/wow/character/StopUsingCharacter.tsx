import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { useCharacterKeeping } from "@mygamingassistant/api-client/wow/hooks/useCharacterKeeping";
import { useToast } from "@platform/mobile";
import { CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";
import KeepAction from "./KeepAction";

/** "Stop using Test Character", with what it keeps and a toast that undoes it; nothing for a character MGA's pages don't use. */
export default function StopUsingCharacter({ slug, name }: { slug: string; name: string }) {
  const { showToast } = useToast();
  const { isInUse, stopUsing } = useCharacterKeeping(slug);
  if (!isInUse) return null;
  return (
    <KeepAction
      label={CHARACTER_COPY.stopUsing(name)}
      note={CHARACTER_COPY.stopUsingNote}
      onPress={() => {
        const undo = stopUsing();
        // The toast is read out, which matters because the button is gone once it has run.
        showToast(CHARACTER_COPY.stoppedUsing(name), "success", { label: CHARACTER_COPY.undo, onPress: undo });
      }}
      testID={CHARACTER_TEST_IDS.stopUsing}
    />
  );
}
