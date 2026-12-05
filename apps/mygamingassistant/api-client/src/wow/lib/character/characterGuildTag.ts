/** A guild as the game writes it under a name, "<topdeadcenter>"; null with no guild. */
export function characterGuildTag(guild: string | null): string | null {
  return guild ? `<${guild}>` : null;
}
