import { EMPTY_ENCHANT_TEXT, ENCHANT_APPLIER_TEXT } from "@mygamingassistant/api-client/wow/data/guild/enchantApplierConfig";
import { blizzardSlotLabel } from "@mygamingassistant/api-client/wow/lib/guild/blizzardSlotLabel";
import type { EmptyEnchantSlot } from "@mygamingassistant/api-client/wow/types/guild/emptyEnchantSlot";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import GuildMemberName from "../GuildMemberName";

/** The unenchanted slots that got no card, one block per member, each with why. */
export default function GuildHelpEmptySlots({ slots }: { slots: readonly EmptyEnchantSlot[] }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  if (slots.length === 0) return null;
  const members = [...new Map(slots.map((slot) => [slot.beneficiary.slug, slot.beneficiary])).values()];
  return (
    <View accessibilityLabel={ENCHANT_APPLIER_TEXT.emptyHeading} style={{ gap: spacing.sm }} testID={GUILD_TEST_IDS.helpEmptySlots}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "700", color: colors.foreground }}>
        {ENCHANT_APPLIER_TEXT.emptyHeading}
      </Text>
      {members.map((member) => (
        <View key={member.slug} style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}>
          <GuildMemberName member={member} />
          {slots
            .filter((slot) => slot.beneficiary.slug === member.slug)
            .map((slot) => (
              <Text key={slot.blizzardSlot} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
                <Text style={{ fontWeight: "600", color: colors.foreground }}>{blizzardSlotLabel(slot.blizzardSlot)}</Text>: {EMPTY_ENCHANT_TEXT[slot.reason]}
              </Text>
            ))}
        </View>
      ))}
    </View>
  );
}
