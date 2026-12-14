import type { GuildHelpMember } from "../../types/guild/guildHelpMember";
import type { GuildMatchBeneficiary, GuildMatchCrafter } from "../../types/guild/guildMatch";

/** The crafter descriptor for a match; null when the member doesn't have the profession. */
export function crafterFor(member: GuildHelpMember, professionId: number): GuildMatchCrafter | null {
  const prof = member.professions.find((p) => p.profession_id === professionId);
  if (!prof) return null;
  return {
    slug: member.slug,
    name: member.name,
    surname: member.surname,
    class_name: member.class_name,
    profession_id: prof.profession_id,
    profession_name: prof.name,
    skill: prof.skill,
    max_skill: prof.max_skill,
  };
}

/** The beneficiary descriptor for a match. */
export function beneficiaryFor(member: GuildHelpMember): GuildMatchBeneficiary {
  return { slug: member.slug, name: member.name, surname: member.surname, class_name: member.class_name, level: member.level };
}
