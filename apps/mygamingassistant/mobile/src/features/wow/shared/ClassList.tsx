import { WOW_CLASSES } from "@mygamingassistant/api-client/wow/data/classes";
import { CLASSES_PATH } from "@mygamingassistant/api-client/wow/data/classes/classesConfig";
import { classRolesLabel } from "@mygamingassistant/api-client/wow/lib/classes/classRoleLabel";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { MoreRow } from "@platform/mobile";
import { useRouter, type Href } from "expo-router";
import { View } from "react-native";
import { CLASS_LIST_ICON_SIZE } from "../../../constants/wowClasses";
import GameIcon from "./GameIcon";

interface ClassListProps {
  /** Takes this screen's place instead of opening on top of it, so Back doesn't return to a dead link. */
  replace?: boolean;
}

/** The nine classes, each opening its page. */
export default function ClassList({ replace = false }: ClassListProps) {
  const router = useRouter();
  return (
    <View testID="class-list">
      {WOW_CLASSES.map((wowClass) => {
        const screen = `${CLASSES_PATH}/${wowClass.id}` as Href;
        return (
          <MoreRow
            icon={<GameIcon icon={classIcon(wowClass.id)} size={CLASS_LIST_ICON_SIZE} />}
            item={{ label: wowClass.name, description: classRolesLabel(wowClass), screen }}
            key={wowClass.id}
            onPress={replace ? () => router.replace(screen) : undefined}
          />
        );
      })}
    </View>
  );
}
