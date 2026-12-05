import { useLazyGetCharacterQuery } from "@mygamingassistant/api-client/wow/api/wowCharacterApi";
import { useRecentCharacters } from "@mygamingassistant/api-client/wow/hooks/useRecentCharacters";
import { CHARACTER_BAD_NAME_MESSAGE, characterLookupProblem } from "@mygamingassistant/api-client/wow/lib/character/characterLookupProblem";
import { characterSlugFromName } from "@mygamingassistant/api-client/wow/lib/character/characterSlug";
import { useNavigation, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Keyboard } from "react-native";
import { CHARACTER_WRONG_ANSWER } from "../constants/wowCharacter";
import { characterHref } from "../utils/characterHref";

/**
 * The hub's name field: asks Blizzard, and opens the character's sheet only once Blizzard knows the name. Until then
 * the typed name stays, with why under it. A name Blizzard knows is remembered.
 */
export function useCharacterLookup() {
  const router = useRouter();
  const navigation = useNavigation();
  const [, remember] = useRecentCharacters();
  const [lookUp] = useLazyGetCharacterQuery();
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string>();
  const [isLooking, setIsLooking] = useState(false);
  // The keyboard's search key and the button can both ask before the screen has drawn again.
  const isAsking = useRef(false);
  // An answer for another name stays cached like any other, so the next try for that name must not settle for it.
  const wronglyAnswered = useRef<string>(undefined);

  function type(next: string) {
    setName(next);
    setProblem(undefined);
  }

  async function submit(): Promise<void> {
    if (isAsking.current || !name.trim()) return;
    const slug = characterSlugFromName(name);
    if (slug === null) {
      setProblem(CHARACTER_BAD_NAME_MESSAGE);
      return;
    }
    // The answer, or why there is none, goes under the field: neither may end up behind the keyboard.
    Keyboard.dismiss();
    isAsking.current = true;
    setIsLooking(true);
    setProblem(undefined);
    let hasLeft = false;
    const stopWatching = navigation.addListener("blur", () => {
      hasLeft = true;
    });
    try {
      const answer = await lookUp(slug, wronglyAnswered.current !== slug).unwrap();
      if (answer.slug !== slug) {
        wronglyAnswered.current = slug;
        setProblem(characterLookupProblem(CHARACTER_WRONG_ANSWER));
        return;
      }
    } catch (error) {
      setProblem(characterLookupProblem(error));
      return;
    } finally {
      stopWatching();
      isAsking.current = false;
      setIsLooking(false);
    }
    remember(slug);
    setName("");
    // Someone who has moved on meanwhile, even if they have come back, isn't pulled to the sheet.
    // The blur alone misses the whole WoW section being left, which takes the hub's listener with it first.
    if (!hasLeft && navigation.isFocused()) router.push(characterHref(slug));
  }

  return { name, problem, isLooking, type, submit };
}
