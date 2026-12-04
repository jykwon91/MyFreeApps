import type { ChangeEntry } from "@mygamingassistant/api-client/wow/types/changes/changeEntry";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

/** "Name — summary"; a link once the app has the page it names. */
export default function ChangeEntryRow({ entry }: { entry: ChangeEntry }) {
  const { colors, fontSize } = useTheme();
  const text = entry.summary ? `${entry.name} — ${entry.summary}` : entry.name;
  const plain = <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{text}</Text>;
  if (!entry.href) return plain;
  return (
    <WowLink fallback={plain} href={entry.href}>
      {(open) => <TextLink label={text} onPress={open} />}
    </WowLink>
  );
}
