import { ADVISOR_PATH } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { OWNED_COPY } from "@mygamingassistant/api-client/wow/data/owned/ownedCopy";
import { useNow } from "@mygamingassistant/api-client/wow/hooks/useNow";
import { bagsReadText } from "@mygamingassistant/api-client/wow/lib/owned/bagsReadText";
import type { OwnedItems } from "@mygamingassistant/api-client/wow/types/owned/ownedItems";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PRE_BIS_CLOCK_MS, PRE_BIS_MESSAGES, PRE_BIS_TEST_IDS } from "../../../constants/wowPreBis";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

/** Where "have it" comes from: what the character wears (and carries, when a bags reading is saved here), or that nobody is chosen. A bags file is added in the Advisor. */
export default function PreBisOwnedNotice({ owned }: { owned: OwnedItems }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const now = useNow(PRE_BIS_CLOCK_MS);
  const body = { fontSize: fontSize.md, color: colors.foreground };
  const { state, bagsSavedAt } = owned;
  const read = bagsSavedAt === null ? null : bagsReadText(bagsSavedAt, now);
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={PRE_BIS_TEST_IDS.owned}>
      {state === "other-class" ? <Text style={{ ...body, color: colors.mutedForeground }}>{OWNED_COPY.otherClass}</Text> : null}
      {state === "no-character" ? (
        <>
          <Text style={body}>{OWNED_COPY.noCharacter}</Text>
          <WowLink href={CHARACTER_PAGE_PATH}>{(open) => <TextLink label={OWNED_COPY.findCharacter} onPress={open} />}</WowLink>
        </>
      ) : null}
      {state === "no-bags" || state === "ready" ? (
        <>
          <Text style={body}>{read ? `${read.text}. ${read.stale ? OWNED_COPY.oldReading : ""}`.trim() : PRE_BIS_MESSAGES.wornOnly}</Text>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{read ? OWNED_COPY.sources : PRE_BIS_MESSAGES.wornFrom}</Text>
          <WowLink href={ADVISOR_PATH}>{(open) => <TextLink label={read ? PRE_BIS_MESSAGES.updateBags : PRE_BIS_MESSAGES.addBags} onPress={open} />}</WowLink>
        </>
      ) : null}
    </View>
  );
}
