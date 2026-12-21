import { useAnnouncement, useTheme } from "@platform/mobile";
import { Text } from "react-native";

interface ResultHeadingProps {
  children: string;
}

/** What came back, as the card's heading — read out when the form gives way to it. */
export default function ResultHeading({ children }: ResultHeadingProps) {
  const { colors, fontSize } = useTheme();
  useAnnouncement(children, "polite");
  return (
    <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
      {children}
    </Text>
  );
}
