import { findClass, type WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { CLASSES_PATH } from "@mygamingassistant/api-client/wow/data/classes/classesConfig";
import { RACES_TEXT } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { ChipButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RACE_CLASS_CHIP_ICON_SIZE } from "../../../constants/wowRaces";
import GameIcon from "../shared/GameIcon";
import WowLink from "../shared/WowLink";

interface RaceClassLinksProps {
  classes: readonly WowClassId[];
  newClasses: readonly WowClassId[];
}

/** A chip per class the race can be; it opens the class, and says when the pairing is new in Forever. */
export default function RaceClassLinks({ classes, newClasses }: RaceClassLinksProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {classes.map((id) => {
        const name = findClass(id)?.name ?? id;
        const label = newClasses.includes(id) ? `${name} · ${RACES_TEXT.newClass}` : name;
        return (
          <WowLink fallback={<Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{label}</Text>} href={`${CLASSES_PATH}/${id}`} key={id}>
            {(open) => <ChipButton icon={<GameIcon icon={classIcon(id)} size={RACE_CLASS_CHIP_ICON_SIZE} />} label={label} onPress={open} />}
          </WowLink>
        );
      })}
    </View>
  );
}
