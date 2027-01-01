import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { sitePagesMentioned } from "@mygamingassistant/api-client/wow/lib/ask/askFollowUps";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ASK_TEST_IDS } from "../../../constants/wowAsk";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

/** The site pages an answer points to, as links: a page the app doesn't have yet is its name, not a link. */
export default function AskFollowUps({ answer }: { answer: string }) {
  const { colors, spacing, fontSize } = useTheme();
  const pages = sitePagesMentioned(answer);
  if (pages.length === 0) return null;
  const muted = { fontSize: fontSize.md, color: colors.mutedForeground };
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.md }} testID={ASK_TEST_IDS.seeAlso}>
      <Text style={muted}>{`${ASK_COPY.seeAlso}:`}</Text>
      {pages.map((page) => (
        <WowLink fallback={<Text style={muted}>{page.title}</Text>} href={page.path} key={page.path}>
          {(open) => <TextLink label={page.title} onPress={open} />}
        </WowLink>
      ))}
    </View>
  );
}
