import { WOW_CLASSES } from "@mygamingassistant/api-client/wow/data/classes";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { OPTION_CLASS_ICON_SIZE } from "../../../constants/classChips";
import GameIcon from "./GameIcon";

/** Every class, with its icon, for a sheet that picks one. */
export const CLASS_PICKER_OPTIONS = WOW_CLASSES.map((c) => ({
  value: c.id,
  label: c.name,
  leading: <GameIcon icon={classIcon(c.id)} size={OPTION_CLASS_ICON_SIZE} />,
}));
