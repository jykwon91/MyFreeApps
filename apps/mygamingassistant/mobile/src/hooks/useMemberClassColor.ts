import { CLASS_COLORS } from "@mygamingassistant/api-client/wow/data/guild/classColors";
import { characterClassId } from "@mygamingassistant/api-client/wow/lib/character/characterClassId";
import { useTheme } from "@platform/mobile";

/** A member's class colour in the theme in use (the darkened shade on a light screen); the text colour for a class the game doesn't have. */
export function useMemberClassColor(className: string | null): string {
  const { colors, isDark } = useTheme();
  const classId = className ? characterClassId(className) : undefined;
  return classId ? CLASS_COLORS[classId][isDark ? "dark" : "light"] : colors.foreground;
}
