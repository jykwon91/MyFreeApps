import { MOUSEOVER_TEMPLATES, SPELL_PLACEHOLDER } from "../../data/macros/macroTemplates";
import type { MacroTemplate } from "../../types/macros/macroTemplate";
import type { MacroTemplateId } from "../../types/macros/macroTemplateId";

/** The macro text with the player's spell, or the placeholder while they haven't typed one. */
export function fillMacroTemplate(template: MacroTemplate, spellName: string): string {
  const spell = spellName.trim() || SPELL_PLACEHOLDER;
  return `#showtooltip\n/cast ${template.conditions} ${spell}`;
}

export function findMacroTemplate(id: MacroTemplateId): MacroTemplate {
  const template = MOUSEOVER_TEMPLATES.find((t) => t.id === id);
  if (!template) throw new Error(`Unknown macro template: ${id}`);
  return template;
}
