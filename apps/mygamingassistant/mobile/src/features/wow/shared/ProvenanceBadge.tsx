import { PROVENANCE_BADGE_HINT, PROVENANCE_DESCRIPTION, PROVENANCE_LABEL } from "@mygamingassistant/api-client/wow/data/provenance/provenanceLabels";
import { checkedProvenanceTag } from "@mygamingassistant/api-client/wow/data/provenance/noSourceTags";
import type { ProvenanceTag } from "@mygamingassistant/api-client/wow/types/provenance/provenanceTag";
import { SheetHeader, SheetModal, SheetScrollView, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Keyboard, Pressable, Text } from "react-native";
import { PROVENANCE_BADGE_HIT_SLOP, PROVENANCE_SHEET_MESSAGES } from "../../../constants/provenance";
import ProvenanceChip from "./ProvenanceChip";

/** Where one fact comes from. A tap says what the tag means. */
export default function ProvenanceBadge(props: ProvenanceTag) {
  const tag = checkedProvenanceTag(props);
  const { provenance, detail, date } = tag;
  const { colors, spacing, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  // Long lists carry hundreds of tags, and a sheet, even closed, listens to the phone: it's made on the first tap, and
  // then kept so that it can slide away.
  const [wasOpened, setWasOpened] = useState(false);
  const label = PROVENANCE_LABEL[provenance];
  const body = { fontSize: fontSize.md, color: colors.foreground };
  return (
    <>
      <Pressable
        accessibilityLabel={`${label}${PROVENANCE_BADGE_HINT}`}
        accessibilityRole="button"
        hitSlop={PROVENANCE_BADGE_HIT_SLOP}
        onPress={() => {
          // Left up, a field's keyboard comes back over the screen when the sheet closes (Android).
          Keyboard.dismiss();
          setWasOpened(true);
          setIsOpen(true);
        }}
        style={({ pressed }) => ({ alignSelf: "flex-start", opacity: pressed ? 0.6 : 1 })}
      >
        <ProvenanceChip tag={tag} />
      </Pressable>
      {wasOpened ? (
        <SheetModal isOpen={isOpen} onRequestClose={() => setIsOpen(false)}>
          <SheetHeader actions={[{ label: PROVENANCE_SHEET_MESSAGES.close, onPress: () => setIsOpen(false) }]} title={label} />
          <SheetScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
            <Text style={body}>{PROVENANCE_DESCRIPTION[provenance]}</Text>
            {detail ? <Text style={body}>{detail}</Text> : null}
            {date ? <Text style={body}>{PROVENANCE_SHEET_MESSAGES.seenOn(date)}</Text> : null}
          </SheetScrollView>
        </SheetModal>
      ) : null}
    </>
  );
}
