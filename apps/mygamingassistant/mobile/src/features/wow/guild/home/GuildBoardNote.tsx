import { useTheme } from "@platform/mobile";
import { Text } from "react-native";

interface GuildBoardNoteProps {
  text: string;
}

/** A small muted line under a board: why some members aren't ranked, or what a gain counts from. */
export default function GuildBoardNote({ text }: GuildBoardNoteProps) {
  const { colors, fontSize } = useTheme();
  return <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{text}</Text>;
}
