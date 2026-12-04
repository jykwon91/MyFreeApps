import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { raceClassNames } from "@mygamingassistant/api-client/wow/lib/races/raceClassNames";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { RACE_ROW_CLASS_ICON_SIZE } from "../../../constants/wowRaces";
import GameIcon from "../shared/GameIcon";

/** A race's classes as their icons, or in words once one can't be loaded: an empty box doesn't say which class it is. */
export default function RaceClassIcons({ classes }: { classes: readonly WowClassId[] }) {
  const { colors, spacing, fontSize } = useTheme();
  const [isMissingIcon, setIsMissingIcon] = useState(false);
  if (isMissingIcon) return <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{raceClassNames(classes)}</Text>;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
      {classes.map((id) => (
        <GameIcon icon={classIcon(id)} key={id} onError={() => setIsMissingIcon(true)} size={RACE_ROW_CLASS_ICON_SIZE} />
      ))}
    </View>
  );
}
