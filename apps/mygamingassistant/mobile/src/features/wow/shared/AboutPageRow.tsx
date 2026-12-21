import { PROVENANCE_LABEL } from "@mygamingassistant/api-client/wow/data/provenance/provenanceLabels";
import type { NoteSegment } from "@mygamingassistant/api-client/wow/types/shared/noteSegment";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import InfoSheetRow from "./InfoSheetRow";

interface AboutPageRowProps {
  title: string;
  paragraphs: readonly (readonly NoteSegment[])[];
}

/** "Where this comes from": a row that opens the page's note on its sources. A source tag reads as its name. */
export default function AboutPageRow({ title, paragraphs }: AboutPageRowProps) {
  const { colors, fontSize } = useTheme();
  return (
    <InfoSheetRow title={title}>
      {paragraphs.map((segments, index) => (
        <Text key={index} style={{ fontSize: fontSize.md, color: colors.foreground }}>
          {segments.map((segment, at) =>
            typeof segment === "string" ? (
              segment
            ) : (
              // A space before the tag, as the website's badge has, so it never runs into the word before it.
              <Text key={at} style={{ fontWeight: "600" }}>
                {" "}({PROVENANCE_LABEL[segment.provenance]})
              </Text>
            ),
          )}
        </Text>
      ))}
    </InfoSheetRow>
  );
}
