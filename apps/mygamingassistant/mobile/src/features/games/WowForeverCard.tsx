import { COMPANION_GAMES, WOW_FOREVER_SLUG } from "@mygamingassistant/api-client/constants/companionGames";
import { type Href, useRouter } from "expo-router";
import { phoneGameTagline } from "../../utils/phoneGameTagline";
import GameCard from "./GameCard";

/** WoW Forever's card, drawn from what the app ships with: its pages are bundled, so it never waits for the server. */
export default function WowForeverCard() {
  const router = useRouter();
  const { name, landingPath } = COMPANION_GAMES[WOW_FOREVER_SLUG];
  return (
    <GameCard
      name={name}
      onPress={() => router.push(landingPath as Href)}
      tagline={phoneGameTagline({ slug: WOW_FOREVER_SLUG, kind: "companion" })}
    />
  );
}
