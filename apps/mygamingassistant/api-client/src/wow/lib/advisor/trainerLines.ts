/** Where to find a profession's trainers for the character's side (Classic places), capitals first. Pure. */
import { PROFESSION_SKILL_LINES } from "../../data/professions/professionSkillLines";
import { PROFESSION_SERVICE_TAG } from "../../data/trainers/trainersConfig";
import { SERVICE_KIND } from "../../data/worldMap/serviceKinds";
import { serviceTrainers } from "../trainers/serviceTrainers";
import { FACTION } from "../../types/worldMap";
import type { GuideProfession } from "../../data/professions/professionPicker";
import type { AdviceLine } from "../../types/advisor/adviceLine";
import type { AdvisorInput } from "../../types/advisor/advisorInput";

const NAMED = 2;

export function professionOfLine(skillLine: number): GuideProfession | null {
  const found = Object.entries(PROFESSION_SKILL_LINES).find(([, line]) => line === skillLine);
  return found ? (found[0] as GuideProfession) : null;
}

export function trainerLines({ services, settings }: Pick<AdvisorInput, "services" | "settings">, profession: GuideProfession, text: string): AdviceLine[] {
  const faction = settings.faction === FACTION.alliance ? FACTION.alliance : FACTION.horde;
  const found = serviceTrainers(services, SERVICE_KIND.professionTrainer, PROFESSION_SERVICE_TAG[profession], faction).slice(0, NAMED);
  if (found.length === 0) return [{ text: `${text}: where isn't in our data.` }];
  return found.map((t, i) => ({
    text: `${i === 0 ? text : "Or"}: ${t.name}`,
    spot: { zoneId: t.zoneId, zoneName: t.where, subzone: "", x: Math.round(t.x), y: Math.round(t.y) },
  }));
}
