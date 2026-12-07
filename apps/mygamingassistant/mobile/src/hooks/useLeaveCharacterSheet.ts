import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { useNavigation, useRouter, type Href } from "expo-router";
import { CHARACTER_HUB_ROUTE } from "../constants/wowCharacter";
import { routeBelow } from "../utils/routeBelow";

/** Leaves a character's sheet for the hub: back to it, or in the sheet's place when it was opened from a link. */
export function useLeaveCharacterSheet(): () => void {
  const router = useRouter();
  const navigation = useNavigation();
  return () => {
    if (routeBelow(navigation.getState())?.name === CHARACTER_HUB_ROUTE) router.back();
    else router.replace(CHARACTER_PAGE_PATH as Href);
  };
}
