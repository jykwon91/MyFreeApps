import { RECIPE_QUERY_MAX_LENGTH, RECIPE_SEARCH_COPY } from "@mygamingassistant/api-client/wow/data/guild/recipeSearchConfig";
import { CharacterCounter, SearchField, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import PlainNote from "../../shared/PlainNote";

interface GuildRecipeControlsProps {
  text: string;
  onText: (text: string) => void;
  onClear: () => void;
  /** A link's search was longer than the server takes and was cut. */
  isCut: boolean;
}

/** The recipe search: the box (never over the server's limit), what to type and how much of the limit is used, and a note when a link's search was cut. */
export default function GuildRecipeControls({ text, onText, onClear, isCut }: GuildRecipeControlsProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View accessibilityLabel={RECIPE_SEARCH_COPY.searchLabel} accessibilityRole="search" style={{ gap: spacing.xs }} testID={GUILD_TEST_IDS.recipeSearch}>
      <SearchField accessibilityLabel={RECIPE_SEARCH_COPY.fieldLabel} maxLength={RECIPE_QUERY_MAX_LENGTH} onChangeText={onText} onClear={onClear} placeholder={RECIPE_SEARCH_COPY.placeholder} value={text} />
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.md }}>
        <Text style={{ flex: 1, fontSize: fontSize.xs, color: colors.mutedForeground }}>{RECIPE_SEARCH_COPY.hint}</Text>
        <CharacterCounter counter={RECIPE_SEARCH_COPY.counter(text.length, RECIPE_QUERY_MAX_LENGTH)} />
      </View>
      {isCut ? <PlainNote testID={GUILD_TEST_IDS.recipeCut} text={RECIPE_SEARCH_COPY.cut(RECIPE_QUERY_MAX_LENGTH)} /> : null}
    </View>
  );
}
