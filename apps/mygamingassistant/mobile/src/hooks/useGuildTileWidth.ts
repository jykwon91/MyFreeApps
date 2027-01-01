import { useTheme } from "@platform/mobile";
import { useWindowDimensions } from "react-native";
import { GUILD_TILE_INSET, GUILD_TILE_WIDTH_SHARE } from "../constants/wowGuildHome";

/** How wide a leaderboard tile is: a share of the Arena's inner width, so the next tile peeks and the row reads as scrolling sideways. */
export function useGuildTileWidth(): number {
  const { spacing } = useTheme();
  const { width } = useWindowDimensions();
  return (width - spacing.lg * GUILD_TILE_INSET.paddings - GUILD_TILE_INSET.borders) * GUILD_TILE_WIDTH_SHARE;
}
