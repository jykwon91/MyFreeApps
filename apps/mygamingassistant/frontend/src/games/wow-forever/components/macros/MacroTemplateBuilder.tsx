import { useId, useState } from "react";
import MacroCard from "@/games/wow-forever/components/macros/MacroCard";
import { MOUSEOVER_TEMPLATES, SPELL_NAME_MAX_LENGTH } from "@mygamingassistant/api-client/wow/data/macros/macroTemplates";
import { fillMacroTemplate } from "@mygamingassistant/api-client/wow/lib/macros/macroTemplates";
import { MACROS_COPY } from "@mygamingassistant/api-client/wow/data/macros/macrosCopy";

/** "Make your own": type any spell and every hover-cast template fills in with it. */
export default function MacroTemplateBuilder() {
  const [spell, setSpell] = useState("");
  const inputId = useId();
  return (
    <div className="space-y-3">
      <h3 className="text-base font-semibold">{MACROS_COPY.builderHeading}</h3>
      <div className="flex flex-col gap-1 max-w-sm">
        <label htmlFor={inputId} className="text-xs font-medium text-muted-foreground">
          {MACROS_COPY.builderSpellLabel}
        </label>
        <input
          id={inputId}
          aria-describedby={`${inputId}-hint`}
          type="text"
          value={spell}
          maxLength={SPELL_NAME_MAX_LENGTH}
          placeholder={MACROS_COPY.builderSpellPlaceholder}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setSpell(e.target.value)}
          className="border rounded-md px-3 py-2 text-base sm:text-sm min-h-[44px] w-full bg-card"
        />
        <span id={`${inputId}-hint`} className="text-xs text-muted-foreground">
          {MACROS_COPY.builderSpellHint}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-3">
        {MOUSEOVER_TEMPLATES.map((template) => (
          <MacroCard
            key={template.id}
            headingLevel="h4"
            title={template.title}
            summary={template.useFor}
            text={fillMacroTemplate(template, spell)}
          />
        ))}
      </div>
    </div>
  );
}
