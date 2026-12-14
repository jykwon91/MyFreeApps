import { useState } from "react";
import { GUILD_HELP_TEXT, MAX_COST_GOLD } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_CONTROL } from "@mygamingassistant/api-client/wow/data/guild/guildStyles";
import type { HelpPriceState } from "@mygamingassistant/api-client/wow/types/guild/helpPriceState";

interface GuildMaxCostControlProps {
  /** The limit in whole gold; null = none. */
  value: number | null;
  onChange: (gold: number | null) => void;
  priceState: HelpPriceState;
  /** Options passed over because their price is unknown (only while a limit applies). */
  hiddenUnknownPrice: number;
  /** Reads the prices again; settles when the read does. */
  onRetryPrices: () => Promise<void>;
}

/** The "Max cost" filter: a gold amount a craft's reagents may cost, with a clear button and what the limit can't do. */
export default function GuildMaxCostControl({ value, onChange, priceState, hiddenUnknownPrice, onRetryPrices }: GuildMaxCostControlProps) {
  const [retrying, setRetrying] = useState(false);
  const hasLimit = value !== null;
  const retry = async () => {
    setRetrying(true);
    try {
      await onRetryPrices();
    } finally {
      setRetrying(false);
    }
  };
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
          max={MAX_COST_GOLD}
          step={1}
          value={value ?? ""}
          onChange={(e) => {
            const gold = Number(e.target.value);
            onChange(e.target.value === "" || !Number.isFinite(gold) || gold < 0 ? null : Math.min(Math.floor(gold), MAX_COST_GOLD));
          }}
          aria-describedby="help-max-cost-hint help-max-cost-note"
          className={GUILD_CONTROL}
          data-testid="help-max-cost-input"
        />
        {hasLimit && (
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label={GUILD_HELP_TEXT.maxCostClearLabel}
            className="min-h-[44px] min-w-[44px] shrink-0 rounded-md border px-3 text-sm font-medium"
            data-testid="help-max-cost-clear"
          >
            {GUILD_HELP_TEXT.maxCostClear}
          </button>
        )}
      </div>
      {!hasLimit && (
        <p id="help-max-cost-hint" className="text-sm text-muted-foreground">
          {GUILD_HELP_TEXT.maxCostHint}
        </p>
      )}
      <p id="help-max-cost-note" className="text-sm text-muted-foreground" role="status" data-testid="help-max-cost-note">
        {hasLimit && priceState === "loading" && GUILD_HELP_TEXT.maxCostPricesLoading}
        {hasLimit && priceState === "unavailable" && GUILD_HELP_TEXT.maxCostPricesUnavailable}
        {hasLimit && priceState === "ready" && hiddenUnknownPrice > 0 && GUILD_HELP_TEXT.maxCostHidden(hiddenUnknownPrice)}
      </p>
      {hasLimit && priceState === "unavailable" && (
        <button
          type="button"
          onClick={retry}
          disabled={retrying}
          className="min-h-[44px] rounded-md border px-3 text-sm font-medium disabled:opacity-60"
          data-testid="help-max-cost-retry"
        >
          {retrying ? GUILD_HELP_TEXT.maxCostRetrying : GUILD_HELP_TEXT.maxCostRetry}
        </button>
      )}
    </div>
  );
}
