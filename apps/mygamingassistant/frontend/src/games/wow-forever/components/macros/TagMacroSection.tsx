import { useId, useState } from "react";
import { AlertBox } from "@platform/ui";
import MacroCard from "@/games/wow-forever/components/macros/MacroCard";
import { MACRO_MAX_LENGTH } from "@mygamingassistant/api-client/wow/data/macros/macroMaxLength";
import { SPELL_NAME_MAX_LENGTH } from "@mygamingassistant/api-client/wow/data/macros/macroTemplates";
import { TAG_DEFAULT_SPELL, TAG_SECTION_ID } from "@mygamingassistant/api-client/wow/data/macros/tagMacro";
import { useScrollToHashOnLoad } from "@/games/wow-forever/hooks/useScrollToHashOnLoad";
import { buildTagMacro, parseMobNames } from "@mygamingassistant/api-client/wow/lib/macros/tagMacro";
import { MACROS_COPY } from "@mygamingassistant/api-client/wow/data/macros/macrosCopy";
import { tagMacroSummary } from "@mygamingassistant/api-client/wow/lib/macros/tagMacroSummary";

const FIELD = "border rounded-md px-3 py-2 text-base sm:text-sm min-h-[44px] w-full bg-card";

/** "Tag a mob first": paste a mob's name, get a macro that targets it and casts an instant spell. */
export default function TagMacroSection() {
  const [names, setNames] = useState("");
  const [spell, setSpell] = useState(TAG_DEFAULT_SPELL);
  const [skull, setSkull] = useState(false);
  const id = useId();
  useScrollToHashOnLoad(TAG_SECTION_ID);
  const mobs = parseMobNames(names);
  const text = buildTagMacro({ mobs, spell, skull });
  return (
    <section id={TAG_SECTION_ID} aria-labelledby={`${id}-heading`} className="space-y-3 scroll-mt-4">
      <h2 id={`${id}-heading`} className="text-lg font-semibold">
        {MACROS_COPY.tagHeading}
      </h2>
      <p className="text-sm text-muted-foreground">
        {MACROS_COPY.tagIntro}
      </p>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-names`} className="text-xs font-medium text-muted-foreground">
            {MACROS_COPY.tagNamesLabel}
          </label>
          <textarea
            id={`${id}-names`}
            aria-describedby={`${id}-names-hint`}
            value={names}
            rows={2}
            placeholder={MACROS_COPY.tagNamesPlaceholder}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setNames(e.target.value)}
            className={FIELD}
            data-testid="tag-mob-names"
          />
          <span id={`${id}-names-hint`} className="text-xs text-muted-foreground">
            {MACROS_COPY.tagNamesHint}
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-spell`} className="text-xs font-medium text-muted-foreground">
            {MACROS_COPY.tagSpellLabel}
          </label>
          <input
            id={`${id}-spell`}
            type="text"
            value={spell}
            maxLength={SPELL_NAME_MAX_LENGTH}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setSpell(e.target.value)}
            className={FIELD}
            data-testid="tag-spell"
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm min-h-[44px] cursor-pointer w-fit">
        <input type="checkbox" checked={skull} onChange={(e) => setSkull(e.target.checked)} className="h-5 w-5" />
        {MACROS_COPY.tagSkullLabel}
      </label>
      <MacroCard headingLevel="h3" title={MACROS_COPY.tagMacroTitle} summary={tagMacroSummary(mobs, spell)} text={text} />
      {text.length > MACRO_MAX_LENGTH && (
        <AlertBox variant="warning">
          {MACROS_COPY.tooLong(text.length)}
        </AlertBox>
      )}
    </section>
  );
}
