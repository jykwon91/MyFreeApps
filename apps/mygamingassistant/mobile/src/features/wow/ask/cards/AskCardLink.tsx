import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import TextLink from "../../shared/TextLink";
import WowLink from "../../shared/WowLink";

interface AskCardLinkProps {
  /** The website's path for the page the card is from. */
  href: string;
  label: string;
}

/** A card's link to its full page: offered, never followed for you, and only a link once the app has that page (until then, its name as plain text). */
export default function AskCardLink({ href, label }: AskCardLinkProps) {
  const { colors, fontSize } = useTheme();
  return (
    <WowLink fallback={<Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{label}</Text>} href={href}>
      {(open) => <TextLink label={label} onPress={open} />}
    </WowLink>
  );
}
