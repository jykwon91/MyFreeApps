import { CLASSES_COPY } from "@mygamingassistant/api-client/wow/data/classes/classesCopy";
import type { ChangeEntry } from "@mygamingassistant/api-client/wow/types/changes/changeEntry";
import { LoadingButton, useTheme } from "@platform/mobile";
import { useContext, useRef, useState, type ComponentRef } from "react";
import { Text, View } from "react-native";
import { CLASS_CHANGES_PREVIEW, CLASS_MESSAGES } from "../../../constants/wowClasses";
import { ScrollBackContext } from "../shared/ScrollBackContext";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import ChangeEntryRow from "./ChangeEntryRow";

interface ChangeGroupProps {
  /** "Talents" or "Class spells". */
  heading: string;
  entries: readonly ChangeEntry[];
  /** The Changes page, filtered to these. */
  seeAllHref: string;
}

/** One kind of change: how many, the first few, and the rest when asked for. */
export default function ChangeGroup({ heading, entries, seeAllHref }: ChangeGroupProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isShowingAll, setIsShowingAll] = useState(false);
  const scrollBack = useContext(ScrollBackContext);
  const topRef = useRef<ComponentRef<typeof View>>(null);

  function toggle() {
    // Closing takes away the rows above the button, which would leave the reader somewhere further down the page.
    if (isShowingAll && topRef.current) scrollBack(topRef.current);
    setIsShowingAll(!isShowingAll);
  }

  if (entries.length === 0) {
    return <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{CLASS_MESSAGES.noneChanged(heading)}</Text>;
  }
  const shown = isShowingAll ? entries : entries.slice(0, CLASS_CHANGES_PREVIEW);
  return (
    <View collapsable={false} ref={topRef} style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {CLASSES_COPY.changedCount(entries.length, heading)}
      </Text>
      {shown.map((entry) => (
        <ChangeEntryRow entry={entry} key={entry.key} />
      ))}
      {entries.length > CLASS_CHANGES_PREVIEW ? (
        <LoadingButton accessibilityState={{ expanded: isShowingAll }} onPress={toggle} variant="secondary">
          {isShowingAll ? CLASS_MESSAGES.showFewer : CLASS_MESSAGES.showAll(entries.length)}
        </LoadingButton>
      ) : null}
      <WowLink href={seeAllHref}>{(open) => <TextLink label={CLASSES_COPY.seeAllInChanges} onPress={open} />}</WowLink>
    </View>
  );
}
