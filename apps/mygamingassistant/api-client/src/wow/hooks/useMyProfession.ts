import { useMemo } from "react";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { useGetCharacterQuery } from "../api/wowCharacterApi";
import { usePlayerSettings } from "./usePlayerSettings";
import { isNotFoundError } from "../lib/isNotFoundError";
import { playerSettingsFromCharacter } from "../lib/character/characterPlayerSettings";
import { myProfession } from "../lib/trainers/myProfession";
import { playerFactionLabel } from "../data/playerFactionOptions";
import type { CraftingProfession } from "../types/crafting";
import type { MyProfessionState } from "../types/trainers/myProfessionState";
import type { PlayerFaction } from "../types/worldMap";

/**
 * The character "Use for MGA's pages" saved, read for `profession` (null = not a crafting profession,
 * nothing is fetched). A saved name Blizzard no longer knows reads as no character.
 */
export function useMyProfession(profession: CraftingProfession | null, pageFaction: PlayerFaction): MyProfessionState {
  const [{ characterSlug }] = usePlayerSettings();
  const slug = profession ? characterSlug : null;
  const { data, error, isFetching, refetch } = useGetCharacterQuery(slug ?? skipToken);
  return useMemo((): MyProfessionState => {
    if (!slug || !profession) return { kind: "none" };
    if (data) {
      const mine = myProfession(data, profession);
      if (!mine) return { kind: "not-learned", characterName: [data.name, data.surname].filter(Boolean).join(" ") };
      const theirFaction = playerSettingsFromCharacter(data)?.faction ?? null;
      const otherFaction = theirFaction && theirFaction !== pageFaction ? playerFactionLabel(theirFaction) : null;
      return { kind: "ready", mine, lastLogin: data.last_login, otherFaction };
    }
    if (error) return isNotFoundError(error) ? { kind: "none" } : { kind: "error", retry: () => void refetch(), retrying: isFetching };
    return { kind: "loading" };
  }, [slug, profession, data, error, isFetching, refetch, pageFaction]);
}
