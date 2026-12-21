import PreBisEnchantView from "@/games/wow-forever/components/preBis/PreBisEnchantView";
import PreBisTick from "@/games/wow-forever/components/preBis/PreBisTick";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { PRE_BIS_NO_AUGMENT_NOTES } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { enchantHaveId } from "@mygamingassistant/api-client/wow/lib/preBis/preBisPlanView";
import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";

/** The best pre-raid enchant per slot with a cheaper one, the slots that have none, and weapon oils (consumables). */
export default function PreBisEnchants({ plan, have }: { plan: PreBisPlan; have: Checklist }) {
  return (
    <div className="space-y-3">
      <ul className="grid gap-3 md:grid-cols-2 items-start">
        {plan.enchants.map(({ slot, best, cheaper, raidOnlyName }) => (
          <li key={slot} data-testid="pre-bis-enchant" className="rounded-xl border bg-card p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{slot}</h3>
              <PreBisTick
                label={best.recipe.name}
                checked={have.checked.has(enchantHaveId(best.recipe.spell))}
                onToggle={() => have.toggle(enchantHaveId(best.recipe.spell))}
              />
            </div>
            <PreBisEnchantView enchant={best} plan={plan} />
            {raidOnlyName ? <p className="text-xs text-muted-foreground">{PRE_BIS_COPY.raidOnlyEnchant(raidOnlyName)}</p> : null}
            {cheaper ? (
              <section className="space-y-1 border-t pt-2">
                <h4 className="text-xs font-semibold uppercase">{PRE_BIS_COPY.cheaper}</h4>
                <PreBisEnchantView enchant={cheaper} plan={plan} />
              </section>
            ) : null}
          </li>
        ))}
      </ul>
      <ul className="text-sm text-muted-foreground space-y-1">
        {PRE_BIS_NO_AUGMENT_NOTES.map((n) => (
          <li key={n.slot}>
            <strong>{n.slot}:</strong> {n.note}
          </li>
        ))}
      </ul>
      {plan.oils.length > 0 ? (
        <section className="rounded-xl border bg-card p-3 space-y-3">
          <h3 className="text-sm font-semibold">{PRE_BIS_COPY.oilsHeading}</h3>
          {plan.oils.map((oil) => (
            <PreBisEnchantView key={oil.recipe.spell} enchant={oil} plan={plan} />
          ))}
        </section>
      ) : null}
    </div>
  );
}
