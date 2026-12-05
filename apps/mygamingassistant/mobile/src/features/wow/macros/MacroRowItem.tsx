import { MACRO_KIND_LABELS } from "@mygamingassistant/api-client/wow/data/macros/macroKinds";
import { MACRO_NAMES } from "@mygamingassistant/api-client/wow/data/macros/macroNames";
import { missingNames } from "@mygamingassistant/api-client/wow/lib/macros/macroNameCheck";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import type { MacroListRow } from "../../../types/MacroListRow";
import MacroCard from "./MacroCard";
import MacroClassHeading from "./MacroClassHeading";

/** One row of the macros-by-class list. */
export default function MacroRowItem({ row }: { row: MacroListRow }) {
  const { colors, fontSize } = useTheme();
  if (row.type === "class") return <MacroClassHeading wowClass={row.wowClass} />;
  if (row.type === "kind") {
    return (
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {MACRO_KIND_LABELS[row.kind]}
      </Text>
    );
  }
  const { macro } = row;
  return (
    <MacroCard
      missing={missingNames(macro, MACRO_NAMES)}
      names={[...macro.spells, ...macro.items]}
      summary={macro.summary}
      text={macro.text}
      title={macro.title}
      unconfirmed={macro.unconfirmed}
    />
  );
}
