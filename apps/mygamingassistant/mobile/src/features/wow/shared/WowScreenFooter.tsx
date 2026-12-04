import { WOW_LEGAL_NOTICE } from "@mygamingassistant/api-client/wow/data/legalNotice";
import { PROVENANCE_GUIDE } from "@mygamingassistant/api-client/wow/data/provenance/provenanceLabels";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { WOW_FOOTER_TEST_ID } from "../../../constants/wowFooter";
import GameDataLine from "./GameDataLine";
import ProvenanceGuideSheet from "./ProvenanceGuideSheet";
import SheetRow from "./SheetRow";

/** Under every WoW Forever screen: what the source tags mean, which game data the app has, and Blizzard's trademark notice. */
export default function WowScreenFooter() {
  const { colors, spacing, fontSize } = useTheme();
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  return (
    <View style={{ gap: spacing.sm }} testID={WOW_FOOTER_TEST_ID}>
      <SheetRow label={PROVENANCE_GUIDE.title} onPress={() => setIsGuideOpen(true)} />
      <GameDataLine />
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{WOW_LEGAL_NOTICE}</Text>
      <ProvenanceGuideSheet isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
    </View>
  );
}
