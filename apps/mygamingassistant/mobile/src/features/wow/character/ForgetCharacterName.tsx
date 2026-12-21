import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";
import { useForgetCharacterName } from "../../../hooks/useForgetCharacterName";
import KeepAction from "./KeepAction";

interface ForgetCharacterNameProps {
  slug: string;
  name: string;
  /** Runs once it is forgotten, for a screen that is of no use without the name. */
  onForgotten?: () => void;
}

/** "Forget Test Character", with what it does; nothing for a name that isn't on the looked-up list, or one MGA's pages use. */
export default function ForgetCharacterName({ slug, name, onForgotten }: ForgetCharacterNameProps) {
  const { canForget, forgetName } = useForgetCharacterName(slug, name);
  if (!canForget) return null;
  return (
    <KeepAction
      label={CHARACTER_COPY.forgetName(name)}
      note={CHARACTER_COPY.forgetNote}
      onPress={() => {
        forgetName();
        onForgotten?.();
      }}
      testID={CHARACTER_TEST_IDS.forget}
    />
  );
}
