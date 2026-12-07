import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { useRecentCharacters } from "@mygamingassistant/api-client/wow/hooks/useRecentCharacters";
import { characterNameFromSlug } from "@mygamingassistant/api-client/wow/lib/character/characterSlug";
import { useTheme } from "@platform/mobile";
import { useRouter } from "expo-router";
import { Keyboard, Text, View } from "react-native";
import { CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";
import { characterHref } from "../../../utils/characterHref";
import LinkRow from "../shared/LinkRow";
import ForgetRecentButton from "./ForgetRecentButton";

/** The names looked up before, newest first, less the selected character, which has its own card. */
export default function RecentCharacterList({ selected }: { selected: string | null }) {
  const { colors, fontSize } = useTheme();
  const router = useRouter();
  const [recent] = useRecentCharacters();
  const others = recent.filter((slug) => slug !== selected);
  if (others.length === 0) return null;

  function open(slug: string) {
    Keyboard.dismiss();
    router.push(characterHref(slug));
  }

  return (
    <View testID={CHARACTER_TEST_IDS.recent}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {CHARACTER_COPY.recent}
      </Text>
      {others.map((slug) => (
        <View key={slug} style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderColor: colors.border }}>
          <View style={{ flex: 1 }}>
            <LinkRow label={characterNameFromSlug(slug)} onPress={() => open(slug)}>
              <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{characterNameFromSlug(slug)}</Text>
            </LinkRow>
          </View>
          <ForgetRecentButton name={characterNameFromSlug(slug)} slug={slug} />
        </View>
      ))}
    </View>
  );
}
