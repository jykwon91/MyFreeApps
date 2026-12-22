import { useAnnouncement, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text } from "react-native";

interface GuildBoardStatusProps {
  text: string;
  testID: string;
  /** The reader has picked a board: the line is read out when it changes, and when it first appears after a pick. */
  hasPicked: boolean;
}

/** The line above a board ("Honorable kills: 10 of 31 shown"), read out politely when the reader picks another board. */
export default function GuildBoardStatus({ text, testID, hasPicked }: GuildBoardStatusProps) {
  const { colors, fontSize } = useTheme();
  // A line that is there when the tab opens is left unsaid; one that first appears after a pick (another board's, or standings that took a moment to load) is read.
  const [isOpenedByPick] = useState(hasPicked);
  useAnnouncement(text, "polite", { onChangeOnly: !isOpenedByPick });
  return (
    <Text accessibilityLiveRegion="none" style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={testID}>
      {text}
    </Text>
  );
}
