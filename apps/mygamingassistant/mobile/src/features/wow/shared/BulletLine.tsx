import { useTheme } from "@platform/mobile";
import { Text } from "react-native";

interface BulletLineProps {
  text: string;
  /** The type size: the sheets' body text is "md", cards' small print "sm". */
  size?: "sm" | "md";
  isMuted?: boolean;
}

/** One point of a short list: the text with a bullet before it, in the single spacing every list on the phone uses. */
export default function BulletLine({ text, size = "md", isMuted = false }: BulletLineProps) {
  const { colors, fontSize } = useTheme();
  return <Text style={{ fontSize: fontSize[size], color: isMuted ? colors.mutedForeground : colors.foreground }}>{`• ${text}`}</Text>;
}
