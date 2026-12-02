import { Platform, Text } from "react-native";
import { LINK_MESSAGES } from "../constants/links";
import { useOpenLink } from "../hooks/useOpenLink";
import { useTheme } from "../theme/useTheme";
import type { LegalInlineTextProps } from "../types/LegalInlineTextProps";

const CODE_FONT = Platform.select({ ios: "Menlo", default: "monospace" });

/** One run of a legal document's text, set inside its paragraph. */
export default function LegalInlineText({ inline, onOpenDocument }: LegalInlineTextProps) {
  const { colors } = useTheme();
  const openLink = useOpenLink();

  if (typeof inline === "string") return <>{inline}</>;
  if ("bold" in inline) return <Text style={{ fontWeight: "700" }}>{inline.bold}</Text>;
  if ("code" in inline) return <Text style={{ fontFamily: CODE_FONT }}>{inline.code}</Text>;

  const { link, text } = inline;
  // A page that lives only on the website isn't a place the phone app sends people; it reads as plain text.
  if (link.kind === "page") return <>{text}</>;

  const linkStyle = { color: colors.primary, textDecorationLine: "underline" } as const;
  if (link.kind === "external") {
    return (
      <Text accessibilityHint={LINK_MESSAGES.opensBrowser} accessibilityRole="link" onPress={() => void openLink(link.url)} style={linkStyle}>
        {text}
      </Text>
    );
  }
  return (
    <Text accessibilityRole="link" onPress={() => onOpenDocument(link.documentId, link.anchor)} style={linkStyle}>
      {text}
    </Text>
  );
}
