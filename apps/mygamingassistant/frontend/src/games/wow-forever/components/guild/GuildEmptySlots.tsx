import GuildMemberLink from "@/games/wow-forever/components/guild/GuildMemberLink";
import { ENCHANT_APPLIER_TEXT, EMPTY_ENCHANT_TEXT } from "@mygamingassistant/api-client/wow/data/guild/enchantApplierConfig";
import { blizzardSlotLabel } from "@mygamingassistant/api-client/wow/lib/guild/blizzardSlotLabel";
import type { EmptyEnchantSlot } from "@mygamingassistant/api-client/wow/types/guild/emptyEnchantSlot";

interface GuildEmptySlotsProps {
  slots: readonly EmptyEnchantSlot[];
}

/** The unenchanted slots that got no card, one block per member, each with why. */
export default function GuildEmptySlots({ slots }: GuildEmptySlotsProps) {
  if (slots.length === 0) return null;
  const members = [...new Map(slots.map((slot) => [slot.beneficiary.slug, slot.beneficiary])).values()];
  return (
    <section className="space-y-2" aria-label={ENCHANT_APPLIER_TEXT.emptyHeading} data-testid="help-empty-slots">
      <h3 className="text-sm font-semibold">{ENCHANT_APPLIER_TEXT.emptyHeading}</h3>
      <ul className="space-y-2">
        {members.map((member) => (
          <li key={member.slug} className="space-y-1 rounded-lg border bg-card px-3 py-2 text-sm">
            <GuildMemberLink member={member} size="sm" />
            <ul className="space-y-0.5 text-muted-foreground">
              {slots
                .filter((slot) => slot.beneficiary.slug === member.slug)
                .map((slot) => (
                  <li key={slot.blizzardSlot}>
                    <span className="font-medium text-foreground">{blizzardSlotLabel(slot.blizzardSlot)}</span>:{" "}
                    {EMPTY_ENCHANT_TEXT[slot.reason]}
                  </li>
                ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
