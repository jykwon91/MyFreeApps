import { MoreRow, useTheme } from "@platform/mobile";
import type { Href } from "expo-router";
import Link from "lucide-react-native/icons/link";
import { RAID_MENU_ROW, RAIDS_ENTRY_PATH } from "../../../constants/wowRaid";
import { WOW_MENU_ICON_SIZE } from "../../../constants/wowMenu";

/** The phone's own row, for the page that opens a raid from its link. The website has no such page: a raid is reached from its Discord post. */
export default function RaidLinkMenuRow() {
  const { colors } = useTheme();
  return (
    <MoreRow
      icon={<Link color={colors.foreground} size={WOW_MENU_ICON_SIZE} />}
      item={{ label: RAID_MENU_ROW.label, description: RAID_MENU_ROW.description, screen: RAIDS_ENTRY_PATH as Href }}
    />
  );
}
