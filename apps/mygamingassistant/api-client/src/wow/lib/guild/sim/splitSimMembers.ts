import { MAX_LEVEL } from "../../../data/levelCap";
import type { GuildHelpMember } from "../../../types/guild/guildHelpMember";
import type { GuildSimMember } from "../../../types/guild/sim/guildSimMember";
import type { GuildSimResponse } from "../../../types/guild/sim/guildSimResponse";
import type { SimMemberNote } from "../../../types/guild/sim/simMemberNote";
import type { SimMemberSplit } from "../../../types/guild/sim/simMemberSplit";
import type { SimQuickReason } from "../../../types/guild/sim/simQuickReason";

/**
 * Why a member's results can't rank for them. Anything left out of every number (a worn effect, a
 * partly modelled ability) has no assumption standing in for it, so the numbers would be of another character.
 */
function quickReason(result: GuildSimMember | undefined): SimQuickReason | null {
  if (!result || result.slots.length === 0) return { kind: "noResults" };
  const { worn, abilities } = result.not_counted;
  const sources = [...new Set(worn.map((effect) => effect.source))];
  if (sources.length > 0) return { kind: "wornEffect", name: sources[0], more: sources.length - 1 };
  if (abilities.length > 0) return { kind: "ability", name: abilities[0].name, more: abilities.length - 1 };
  return null;
}

/**
 * Which level-60 members are ranked by their simulation, and what to say about them. With nothing stored
 * at all (no run yet) nobody is, and there is nothing to say.
 */
export function splitSimMembers(members: readonly GuildHelpMember[], sim: GuildSimResponse | undefined): SimMemberSplit {
  const simulated = new Map<string, GuildSimMember>();
  const notes: SimMemberNote[] = [];
  if (!sim || sim.members.length === 0) return { simulated, notes };

  const results = new Map(sim.members.map((member) => [member.slug, member]));
  for (const { slug, level } of members) {
    if (level < MAX_LEVEL) continue;
    const result = results.get(slug);
    const reason = quickReason(result);
    if (reason) {
      notes.push({ slug, kind: "quick", reason });
      continue;
    }
    simulated.set(slug, result!);
    const names = [...new Set(result!.slots.flatMap((slot) => slot.uncounted))];
    if (names.length > 0) notes.push({ slug, kind: "uncounted", names });
  }
  return { simulated, notes };
}
