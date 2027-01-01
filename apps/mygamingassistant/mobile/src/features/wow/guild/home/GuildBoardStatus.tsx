import { useAnnouncement, useTheme } from "@platform/mobile";
import { useEffect } from "react";
import { Text } from "react-native";

interface GuildBoardStatusProps {
  text: string;
  testID: string;
  /** The reader picked this board and its line has not been read yet: it is read once, when it shows. A refresh that changes the counts stays silent. */
  isOwed: boolean;
  onRead: () => void;
}

/** The line above a board ("Honorable kills: 10 of 31 shown"), read out politely once after the reader picks that board. */
export default function GuildBoardStatus({ text, testID, isOwed, onRead }: GuildBoardStatusProps) {
  const { colors, fontSize } = useTheme();
  useAnnouncement(isOwed ? text : undefined, "polite");
  useEffect(() => {
    if (isOwed) onRead();
  }, [isOwed, onRead]);
  return (
    <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={testID}>
      {text}
    </Text>
  );
}
