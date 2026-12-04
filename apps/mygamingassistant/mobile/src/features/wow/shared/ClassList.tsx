import { WOW_CLASSES } from "@mygamingassistant/api-client/wow/data/classes";
import { CLASSES_PATH } from "@mygamingassistant/api-client/wow/data/classes/classesConfig";
import { classRolesLabel } from "@mygamingassistant/api-client/wow/lib/classes/classRoleLabel";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { useTheme } from "@platform/mobile";
import { useRouter, type Href } from "expo-router";
import { Text, View } from "react-native";
import { CLASS_LIST_ICON_SIZE } from "../../../constants/wowClasses";
import GameIcon from "./GameIcon";
import LinkRow from "./LinkRow";

interface ClassListProps {
  /** Takes this screen's place instead of opening on top of it, so Back doesn't return to a dead link. */
  replace?: boolean;
}

/** The nine classes, each opening its page. */
export default function ClassList({ replace = false }: ClassListProps) {
  const router = useRouter();
  const { colors, fontSize } = useTheme();
  return (
    <View testID="class-list">
      {WOW_CLASSES.map((wowClass) => {
        const screen = `${CLASSES_PATH}/${wowClass.id}` as Href;
        const roles = classRolesLabel(wowClass);
        return (
          <LinkRow
            key={wowClass.id}
            label={`${wowClass.name}, ${roles}`}
            leading={<GameIcon icon={classIcon(wowClass.id)} size={CLASS_LIST_ICON_SIZE} />}
            onPress={() => (replace ? router.replace(screen) : router.push(screen))}
          >
            <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{wowClass.name}</Text>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{roles}</Text>
          </LinkRow>
        );
      })}
    </View>
  );
}
