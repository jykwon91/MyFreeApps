import { GUILD_HELP_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_CONTROL } from "@mygamingassistant/api-client/wow/data/guild/guildStyles";
import type { HelpPriceState } from "@mygamingassistant/api-client/wow/types/guild/helpPriceState";

interface GuildMaxCostControlProps {
  /** The limit in whole gold; null = none. */
  value: number | null;
  onChange: (gold: number | null) => void;
  priceState: HelpPriceState;
  /** Options passed over because their price is unknown (only while a limit applies). */
  hiddenUnknownPrice: number;
}

/** The "Max cost" filter: a gold amount a craft's reagents may cost, with a clear button and what the limit can't do. */
export default function GuildMaxCostControl({ value, onChange, priceState, hiddenUnknownPrice }: GuildMaxCostControlProps) {
  const hasLimit = value !== null;
  return (
    <div className="space-y-1" data-testid="help-max-cost">
      <label htmlFor="help-max-cost-input" className="block text-sm font-medium text-foreground">
        {GUILD_HELP_TEXT.maxCostLabel}
      </label>
      <div className="flex gap-2">
        <input
          id="help-max-cost-input"
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          value={value ?? ""}
          onChange={(e) => {
            const gold = Number(e.target.value);
            onChange(e.target.value === "" || !Number.isFinite(gold) || gold < 0 ? null : Math.floor(gold));
          }}
          aria-describedby="help-max-cost-note"
          className={GUILD_CONTROL}
          data-testid="help-max-cost-input"
        />
        {hasLimit && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="min-h-[44px] min-w-[44px] shrink-0 rounded-md border px-3 text-sm font-medium"
            data-testid="help-max-cost-clear"
          >
            {GUILD_HELP_TEXT.maxCostClear}
          </button>
        )}
      </div>
      <p id="help-max-cost-note" className="text-sm text-muted-foreground" role="status" data-testid="help-max-cost-note">
        {!hasLimit && GUILD_HELP_TEXT.maxCostHint}
        {hasLimit && priceState === "loading" && GUILD_HELP_TEXT.maxCostPricesLoading}
        {hasLimit && priceState === "unavailable" && GUILD_HELP_TEXT.maxCostPricesUnavailable}
        {hasLimit && priceState === "ready" && hiddenUnknownPrice > 0 && GUILD_HELP_TEXT.maxCostHidden(hiddenUnknownPrice)}
      </p>
    </div>
  );
}
