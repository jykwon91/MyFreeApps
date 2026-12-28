import { sourceSiteName } from "@mybookkeeper/api-client/utils/savingsFormat";
import { isHttpsUrl, MIN_TOUCH_TARGET, useOpenLink, useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";
import { SAVINGS_SCREEN_MESSAGES as MESSAGES } from "../../constants/savings";

interface SavingsSourceLinkProps {
  url: string;
}

/** A page the research read, named by its site. The research read the open web, so only an https page is opened; any other is shown as text. */
export default function SavingsSourceLink({ url }: SavingsSourceLinkProps) {
  const { colors, fontSize } = useTheme();
  const open = useOpenLink();
  const name = sourceSiteName(url);
  if (!isHttpsUrl(url)) {
    return <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{name}</Text>;
  }
  return (
    <Pressable
      accessibilityHint={MESSAGES.sourceOpens}
      accessibilityRole="link"
      onPress={() => void open(url)}
      style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}
    >
      <Text style={{ color: colors.primary, fontSize: fontSize.sm, textDecorationLine: "underline" }}>{name}</Text>
    </Pressable>
  );
}
