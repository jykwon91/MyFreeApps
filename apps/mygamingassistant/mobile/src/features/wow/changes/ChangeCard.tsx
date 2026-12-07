import { CHANGE_KIND_LABEL } from "@mygamingassistant/api-client/wow/data/changes/changeCategories";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { changeClassNames } from "@mygamingassistant/api-client/wow/lib/changes/changeClassNames";
import type { ChangeEntry } from "@mygamingassistant/api-client/wow/types/changes/changeEntry";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { Chip, useTheme } from "@platform/mobile";
import { memo } from "react";
import { Text, View } from "react-native";
import { CHANGE_ICON_SIZE, CHANGES_TEST_IDS } from "../../../constants/wowChanges";
import GameIcon from "../shared/GameIcon";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import ChangeName from "./ChangeName";
import ChangeRows from "./ChangeRows";

interface ChangeCardProps {
  entry: ChangeEntry;
  /** Null until the icon map has loaded (or if it can't): an item's frame shows empty meanwhile. */
  icons: WowIconFile | null;
}

/**
 * One change: icon, name, kind and classes, where each side comes from (Forever's, and Classic's when there is a Classic side),
 * what changed in words, then the lines stacked. An item's icon is looked up here, from the item the row names.
 */
function ChangeCard({ entry, icons }: ChangeCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const classNames = changeClassNames(entry.classes);
  const icon = entry.icon ?? (icons && entry.iconItemId !== null ? itemIcon(entry.iconItemId, icons) : null);
  return (
    <View style={{ marginBottom: spacing.md }}>
      <View
        style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
        testID={CHANGES_TEST_IDS.card}
      >
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
          <GameIcon icon={icon} size={CHANGE_ICON_SIZE} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <ChangeName entry={entry} />
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
              <Chip label={CHANGE_KIND_LABEL[entry.kind]} />
              {classNames ? <Chip label={classNames} /> : null}
              <ProvenanceBadge {...entry.provenance} />
              {entry.kind === "changed" ? <ProvenanceBadge provenance={PROVENANCE.classic} /> : null}
            </View>
          </View>
        </View>
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{entry.summary}</Text>
        {entry.rows.length > 0 ? <ChangeRows rows={entry.rows} /> : null}
      </View>
    </View>
  );
}

export default memo(ChangeCard);
