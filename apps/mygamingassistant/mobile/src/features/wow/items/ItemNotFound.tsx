import { ITEM_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import { itemBrowserHref } from "@mygamingassistant/api-client/wow/lib/itemBrowser/itemBrowserHref";
import { LoadingButton, useTheme } from "@platform/mobile";
import { useRouter, type Href } from "expo-router";
import { Text, View } from "react-native";
import { ITEM_MESSAGES, ITEM_TEST_IDS } from "../../../constants/wowItems";

interface ItemNotFoundProps {
  /** The Classic item's name when the link is to one the game files haven't shown; null for a link to no item. */
  name: string | null;
}

/**
 * A Classic item WoW Forever hasn't shown yet, or a link to no item. It offers a search of the Items list, which replaces this
 * screen, so Back doesn't land on the bad link. (The website's finder needs the 1.3 MB item list, which the phone doesn't carry.)
 */
export default function ItemNotFound({ name }: ItemNotFoundProps) {
  const { colors, spacing, fontSize } = useTheme();
  const router = useRouter();
  return (
    <View style={{ gap: spacing.md }} testID={ITEM_TEST_IDS.notFound}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "600", color: colors.foreground }}>
        {name ?? ITEM_PAGE_COPY.notFoundTitle}
      </Text>
      {name ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ITEM_PAGE_COPY.unseenSubtitle}</Text> : null}
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{name ? ITEM_PAGE_COPY.unseenMessage : ITEM_PAGE_COPY.unknownMessage}</Text>
      <LoadingButton onPress={() => router.dismissTo(itemBrowserHref(name ?? "") as Href)} variant="secondary">
        {ITEM_MESSAGES.searchAction(name ?? "")}
      </LoadingButton>
    </View>
  );
}
