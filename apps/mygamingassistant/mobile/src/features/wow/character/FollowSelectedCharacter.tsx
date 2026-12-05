import { useFollowSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/useFollowSelectedCharacter";

/** The saved faction, class and level stay on the selected character's own. Draws nothing, so a poll redraws nothing else. */
export default function FollowSelectedCharacter() {
  useFollowSelectedCharacter();
  return null;
}
