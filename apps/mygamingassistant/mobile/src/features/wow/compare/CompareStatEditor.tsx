import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import type { StatKey, StatValues } from "@mygamingassistant/api-client/wow/data/statKeys";
import { firstUnusedStat, presentStatKeys, removedStatKeys, renamedStat, statAmountText, withoutStat } from "@mygamingassistant/api-client/wow/lib/compare/statEdits";
import { changedStatKeys } from "@mygamingassistant/api-client/wow/lib/itemNumbers";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import CompareStatRow from "./CompareStatRow";

interface CompareStatEditorProps {
  itemName: string;
  stats: StatValues;
  /** The game-file stats, when the item was picked from them; changed rows get marked. */
  baseline: StatValues | null;
  onChange: (stats: StatValues) => void;
}

/** The editable list of an item's stats: fix anything the reader got wrong. */
export default function CompareStatEditor({ itemName, stats, baseline, onChange }: CompareStatEditorProps) {
  const { colors, spacing, fontSize } = useTheme();
  const keys = presentStatKeys(stats);
  const firstUnused = firstUnusedStat(stats);
  const changed = new Set<StatKey>(baseline ? changedStatKeys(stats, baseline) : []);
  const removed = baseline ? removedStatKeys(stats, changed) : [];
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };

  function rename(from: StatKey, to: string) {
    const next = renamedStat(stats, from, to);
    if (next !== stats) onChange(next);
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ ...muted, fontWeight: "600" }}>
        {COMPARE_COPY.statsHeading}
      </Text>
      {keys.length === 0 ? <Text style={muted}>{COMPARE_COPY.noStats}</Text> : null}
      {keys.map((key) => (
        <CompareStatRow
          changedFrom={baseline && changed.has(key) ? { was: baseline[key] } : null}
          itemName={itemName}
          key={key}
          onAmount={(amount) => onChange({ ...stats, [key]: amount })}
          onRemove={() => onChange(withoutStat(stats, key))}
          onRename={(to) => rename(key, to)}
          statKey={key}
          stats={stats}
        />
      ))}
      {baseline && removed.length > 0 ? <Text style={muted}>{COMPARE_COPY.removedStats(removed.map((key) => statAmountText(key, baseline[key])).join(", "))}</Text> : null}
      {firstUnused ? (
        <LoadingButton onPress={() => onChange({ ...stats, [firstUnused]: 0 })} variant="secondary">
          {COMPARE_COPY.addStat}
        </LoadingButton>
      ) : null}
    </View>
  );
}
