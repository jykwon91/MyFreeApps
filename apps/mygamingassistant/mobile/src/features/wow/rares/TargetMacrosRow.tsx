import { MACRO_MAX_CHARS } from "@mygamingassistant/api-client/wow/data/rares/raresConfig";
import { RARE_MACROS_COPY } from "@mygamingassistant/api-client/wow/data/rares/raresCopy";
import { targetMacros } from "@mygamingassistant/api-client/wow/lib/rares/targetMacros";
import type { Rare } from "@mygamingassistant/api-client/wow/types/rares/rare";
import { useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { RARES_TEST_IDS } from "../../../constants/wowRares";
import InfoSheetRow from "../shared/InfoSheetRow";
import MacroLineActions from "../shared/MacroLineActions";
import MacroTextBox from "../shared/MacroTextBox";

/** `/target` macros for every rare in the list, split to fit the game's 255 characters, each with its count, Copy and Share; in a sheet from this row. */
export default function TargetMacrosRow({ rares }: { rares: readonly Rare[] }) {
  const { colors, spacing, fontSize } = useTheme();
  const macros = useMemo(() => targetMacros(rares.map((rare) => rare.name)), [rares]);
  if (macros.length === 0) return null;
  return (
    <View testID={RARES_TEST_IDS.macros}>
      <InfoSheetRow title={RARE_MACROS_COPY.summary(rares.length, macros.length)}>
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{RARE_MACROS_COPY.intro}</Text>
        {macros.map((macro, index) => {
          const title = RARE_MACROS_COPY.macroName(index, macros.length);
          return (
            <View key={macro.text} style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: spacing.sm }}>
                <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{title}</Text>
                <Text style={{ fontSize: fontSize.sm, color: macro.length > MACRO_MAX_CHARS ? colors.destructive : colors.mutedForeground }}>{RARE_MACROS_COPY.characters(macro.length)}</Text>
              </View>
              <MacroTextBox text={macro.text} />
              <MacroLineActions text={macro.text} title={title} />
            </View>
          );
        })}
      </InfoSheetRow>
    </View>
  );
}
