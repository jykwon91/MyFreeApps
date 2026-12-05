import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { SPELL_ICON_SIZE, SPELLBOOK_MESSAGES, SPELLBOOK_SKELETON_CARDS, SPELLBOOK_TEST_IDS } from "../../../constants/wowSpellbook";

/** The loaded screen's shape: search, Filters button, count, a tab heading, spell cards, then the source note's row. */
export default function SpellbookSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const card = { gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border };
  return (
    <LoadingRegion label={SPELLBOOK_MESSAGES.loading} style={{ gap: spacing.lg }}>
      <View testID={SPELLBOOK_TEST_IDS.search}>
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
      <View testID={SPELLBOOK_TEST_IDS.filters}>
        <Skeleton height={MIN_TOUCH_TARGET} width="30%" />
      </View>
      <View testID={SPELLBOOK_TEST_IDS.count}>
        <Skeleton height={fontSize.sm} width="35%" />
      </View>
      <View style={{ gap: spacing.sm }}>
        <View testID={SPELLBOOK_TEST_IDS.tabHeading}>
          <Skeleton height={fontSize.lg} width="30%" />
        </View>
        {Array.from({ length: SPELLBOOK_SKELETON_CARDS }, (_, index) => (
          <View key={index} style={card} testID={SPELLBOOK_TEST_IDS.card}>
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              <Skeleton height={SPELL_ICON_SIZE} width={SPELL_ICON_SIZE} />
              <View style={{ flex: 1, gap: spacing.sm }}>
                <Skeleton height={fontSize.md} width="45%" />
                <Skeleton height={fontSize.sm} width="60%" />
              </View>
            </View>
            <Skeleton height={MIN_TOUCH_TARGET} />
          </View>
        ))}
      </View>
      <View style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", borderTopWidth: 1, borderColor: colors.border }} testID={SPELLBOOK_TEST_IDS.about}>
        <Skeleton height={fontSize.md} width="55%" />
      </View>
    </LoadingRegion>
  );
}
