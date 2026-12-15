import { isPermanentlyEnchanted } from "../isPermanentlyEnchanted";
import type { GuildHelpEquippedItem } from "../../../types/guild/guildHelpEquippedItem";
import type { GuildSimOption } from "../../../types/guild/sim/guildSimOption";

/**
 * Whether a stored option goes on a card. Upgrades and trade-offs always. An enchant the sim judged no
 * upgrade (under its 0.5% threshold) only on a slot worn unenchanted, where it still adds something, so the
 * slot shows its best enchant rather than nothing; never one that gains nothing or that it measured as worse.
 */
export function showsSimOption(option: GuildSimOption, worn: GuildHelpEquippedItem | undefined): boolean {
  if (option.verdict !== "not_upgrade") return true;
  if (option.kind !== "enchant" || !worn || isPermanentlyEnchanted(worn)) return false;
  return (
    option.metrics.some((metric) => (metric.gain ?? 0) > 0) && !option.metrics.some((metric) => metric.outcome === "worse")
  );
}
