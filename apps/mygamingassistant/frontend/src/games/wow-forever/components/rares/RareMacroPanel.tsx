import { useMemo } from "react";
import clsx from "clsx";
import CopyButton from "@/games/wow-forever/components/worldMap/CopyButton";
import { RARE_MACROS_COPY } from "@mygamingassistant/api-client/wow/data/rares/raresCopy";
import { MACRO_MAX_CHARS } from "@mygamingassistant/api-client/wow/data/rares/raresConfig";
import { targetMacros } from "@mygamingassistant/api-client/wow/lib/rares/targetMacros";
import type { Rare } from "@mygamingassistant/api-client/wow/types/rares/rare";

/** `/target` macros for every rare in the list, split to fit the game's 255 characters, each with its count and a copy button. */
export default function RareMacroPanel({ rares }: { rares: readonly Rare[] }) {
  const macros = useMemo(() => targetMacros(rares.map((r) => r.name)), [rares]);
  if (macros.length === 0) return null;
  return (
    <details className="rounded-xl border bg-card p-3 text-sm sm:p-4" data-testid="rare-macros">
      <summary className="min-h-[44px] cursor-pointer content-center font-medium">
        {RARE_MACROS_COPY.summary(rares.length, macros.length)}
      </summary>
      <p className="mt-2 text-muted-foreground">{RARE_MACROS_COPY.intro}</p>
      <ol className="mt-3 space-y-3">
        {macros.map((macro, i) => (
          <li key={macro.text} className="space-y-2" data-testid="rare-macro">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{RARE_MACROS_COPY.macroName(i, macros.length)}</span>
              <span
                className={clsx("tabular-nums text-xs", macro.length > MACRO_MAX_CHARS ? "text-red-600" : "text-muted-foreground")}
                data-testid="rare-macro-count"
              >
                {RARE_MACROS_COPY.characters(macro.length)}
              </span>
            </div>
            <pre className="whitespace-pre-wrap break-all rounded bg-muted/40 p-2 text-xs">{macro.text}</pre>
            <CopyButton text={macro.text} label={macros.length > 1 ? `Copy macro ${i + 1}` : "Copy macro"} title="Copy this macro" />
          </li>
        ))}
      </ol>
    </details>
  );
}
