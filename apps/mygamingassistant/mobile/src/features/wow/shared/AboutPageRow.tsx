import { PROVENANCE_LABEL } from "@mygamingassistant/api-client/wow/data/provenance/provenanceLabels";
import type { NoteSegment } from "@mygamingassistant/api-client/wow/types/shared/noteSegment";
import { SheetHeader, SheetModal, SheetScrollView, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text } from "react-native";
import { WOW_FOOTER_MESSAGES } from "../../../constants/wowFooter";
import SheetRow from "./SheetRow";

interface AboutPageRowProps {
  title: string;
  paragraphs: readonly (readonly NoteSegment[])[];
}

/** "Where this comes from": a row that opens the page's note on its sources. A source tag reads as its name. */
export default function AboutPageRow({ title, paragraphs }: AboutPageRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <SheetRow label={title} onPress={() => setIsOpen(true)} />
      <SheetModal isOpen={isOpen} onRequestClose={() => setIsOpen(false)}>
        <SheetHeader actions={[{ label: WOW_FOOTER_MESSAGES.close, onPress: () => setIsOpen(false) }]} title={title} />
        <SheetScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
          {paragraphs.map((segments, index) => (
            <Text key={index} style={{ fontSize: fontSize.md, color: colors.foreground }}>
              {segments.map((segment, at) =>
                typeof segment === "string" ? (
                  segment
                ) : (
                  <Text key={at} style={{ fontWeight: "600" }}>
                    ({PROVENANCE_LABEL[segment.provenance]})
                  </Text>
                ),
              )}
            </Text>
          ))}
        </SheetScrollView>
      </SheetModal>
    </>
  );
}
