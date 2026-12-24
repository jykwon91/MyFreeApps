import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { Pressable, Text } from "react-native";
import { PHONE_PEOPLE_MESSAGES } from "../../constants/people";
import type { PersonCompanyLinkProps } from "../../types/PersonCompanyLinkProps";

/** The company someone is at, opening its screen. */
export default function PersonCompanyLink({ companyId, companyName }: PersonCompanyLinkProps) {
  const { colors, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityHint={PHONE_PEOPLE_MESSAGES.companyHint}
      accessibilityRole="link"
      onPress={() => router.push(`/companies/${companyId}`)}
      style={({ pressed }) => ({ alignSelf: "flex-start", minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
    >
      <Text style={{ fontSize: fontSize.md, color: colors.primary, textDecorationLine: "underline" }}>{companyName}</Text>
    </Pressable>
  );
}
