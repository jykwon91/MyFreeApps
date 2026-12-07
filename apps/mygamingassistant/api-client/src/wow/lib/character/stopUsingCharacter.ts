import type { PlayerSettings } from "../../hooks/usePlayerSettings";

/**
 * Stops MGA's pages using the selected character: they no longer follow it, and nothing typed over its values is
 * marked as typed over any more. The faction, class and level now saved stay, so no page changes under the player.
 */
export function stopUsingCharacter(update: (patch: Partial<PlayerSettings>) => void): void {
  update({ characterSlug: null });
}
