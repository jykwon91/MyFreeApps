import { WOW_LEGAL_NOTICE } from "@mygamingassistant/api-client/wow/data/legalNotice";
import { PROVENANCE_GUIDE } from "@mygamingassistant/api-client/wow/data/provenance/provenanceLabels";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { IN_APP_LINK_GLYPH } from "../../../constants/gameBoard";
import { WOW_FOOTER_TEST_ID } from "../../../constants/wowFooter";
import ProvenanceGuideSheet from "./ProvenanceGuideSheet";

/** Under every WoW Forever screen: what the source tags mean, and Blizzard's trademark notice. */
export default function WowScreenFooter() {
  const { colors, spacing, fontSize } = useTheme();
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  return (
    <View style={{ gap: spacing.sm }} testID={WOW_FOOTER_TEST_ID}>
      <Pressable
        accessibilityLabel={PROVENANCE_GUIDE.title}
        accessibilityRole="button"
        onPress={() => setIsGuideOpen(true)}
        style={({ pressed }) => ({
          minHeight: MIN_TOUCH_TARGET,
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.sm,
          borderTopWidth: 1,
          borderColor: colors.border,
          backgroundColor: pressed ? colors.muted : undefined,
        })}
      >
        <Text style={{ flex: 1, fontSize: fontSize.md, color: colors.foreground }}>{PROVENANCE_GUIDE.title}</Text>
        <Text importantForAccessibility="no" style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>
          {IN_APP_LINK_GLYPH}
        </Text>
      </Pressable>
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{WOW_LEGAL_NOTICE}</Text>
      <ProvenanceGuideSheet isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
    </View>
  );
}
