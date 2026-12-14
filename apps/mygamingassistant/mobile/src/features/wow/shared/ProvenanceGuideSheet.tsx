import { PROVENANCE_DESCRIPTION, PROVENANCE_GUIDE, PROVENANCE_ORDER } from "@mygamingassistant/api-client/wow/data/provenance/provenanceLabels";
import { SheetHeader, SheetModal, SheetScrollView, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROVENANCE_SHEET_MESSAGES } from "../../../constants/provenance";
import { legendTag } from "@mygamingassistant/api-client/wow/data/provenance/noSourceTags";
import ProvenanceChip from "./ProvenanceChip";

interface ProvenanceGuideSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

/** What each of the five tags means. */
export default function ProvenanceGuideSheet({ isOpen, onClose }: ProvenanceGuideSheetProps) {
  const { colors, spacing, fontSize } = useTheme();
  const body = { fontSize: fontSize.md, color: colors.foreground };
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader actions={[{ label: PROVENANCE_SHEET_MESSAGES.close, onPress: onClose }]} title={PROVENANCE_GUIDE.title} />
      <SheetScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}>
        <Text style={body}>{PROVENANCE_GUIDE.intro}</Text>
        {PROVENANCE_ORDER.map((provenance) => (
          <View key={provenance} style={{ gap: spacing.xs }}>
            <ProvenanceChip tag={legendTag(provenance)} />
            <Text style={body}>{PROVENANCE_DESCRIPTION[provenance]}</Text>
          </View>
        ))}
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PROVENANCE_GUIDE.untagged}</Text>
      </SheetScrollView>
    </SheetModal>
  );
}
