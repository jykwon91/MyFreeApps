import type { ChangeEntry } from "@mygamingassistant/api-client/wow/types/changes/changeEntry";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { CHANGE_NAME_LINES } from "../../../constants/wowChanges";
import ItemNameLink from "../items/ItemNameLink";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

/**
 * A row's name: an item's opens its details sheet; a talent, quest or zone is a link once the app has that page, and plain text
 * until then.
 */
export default function ChangeName({ entry }: { entry: ChangeEntry }) {
  const { colors, fontSize } = useTheme();
  if (entry.itemId !== null) return <ItemNameLink itemId={entry.itemId} name={entry.name} />;
  const plain = (
    <Text numberOfLines={CHANGE_NAME_LINES} style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
      {entry.name}
    </Text>
  );
  if (entry.href === null) return plain;
  return (
    <WowLink fallback={plain} href={entry.href}>
      {(open) => <TextLink label={entry.name} onPress={open} />}
    </WowLink>
  );
}
