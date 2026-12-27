import { AI_REFUSAL_MESSAGES } from "@myjobhunter/api-client/constants/aiRefusalMessages";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";

/** Shown beside a disabled AI action for a user outside private testing. */
export default function AiNotEnabledNotice() {
  const { colors, fontSize } = useTheme();
  return <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{AI_REFUSAL_MESSAGES.ai_not_enabled}</Text>;
}
