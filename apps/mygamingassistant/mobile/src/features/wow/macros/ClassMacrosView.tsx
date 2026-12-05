import { useMacroClassFilter } from "@mygamingassistant/api-client/wow/hooks/useMacroClassFilter";
import { macroClassGroups } from "@mygamingassistant/api-client/wow/lib/macros/macroCatalog";
import { useAnnouncement, useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { FlatList, Text, View } from "react-native";
import { MACRO_MESSAGES, MACROS_TEST_ID } from "../../../constants/wowMacros";
import { macroListRows } from "../../../utils/macroListRows";
import { macrosViewHeading } from "../../../utils/macrosViewHeading";
import WowScreenFooter from "../shared/WowScreenFooter";
import MacroClassField from "./MacroClassField";
import MacroHowToRow from "./MacroHowToRow";
import MacroRowItem from "./MacroRowItem";
import MacrosAbout from "./MacrosAbout";
import MacroViewHeading from "./MacroViewHeading";

/** The ready-made macros: every class's, or the one picked, hover cast first. */
export default function ClassMacrosView() {
  const { colors, spacing, fontSize } = useTheme();
  const [filter, setFilter] = useMacroClassFilter();
  const rows = useMemo(() => macroListRows(macroClassGroups(filter)), [filter]);
  const count = MACRO_MESSAGES.macroCount(rows.filter((row) => row.type === "macro").length);
  useAnnouncement(count, "polite", { onChangeOnly: true });

  return (
    <FlatList
      ListFooterComponent={
        <View style={{ gap: spacing.lg, paddingTop: spacing.md }}>
          <MacrosAbout />
          <WowScreenFooter />
        </View>
      }
      ListHeaderComponent={
        <View style={{ gap: spacing.md }}>
          <MacroHowToRow />
          <MacroViewHeading title={macrosViewHeading("class")} />
          <MacroClassField onChange={setFilter} value={filter} />
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{count}</Text>
        </View>
      }
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      data={rows}
      keyExtractor={(row) => row.key}
      renderItem={({ item }) => <MacroRowItem row={item} />}
      style={{ backgroundColor: colors.background }}
      testID={`${MACROS_TEST_ID}-class`}
    />
  );
}
