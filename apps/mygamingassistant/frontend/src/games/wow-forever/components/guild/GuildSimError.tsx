import { GUILD_SIM_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";

interface GuildSimErrorProps {
  onRetry: () => void;
  retrying: boolean;
}

/** The simulation results didn't load: the quick picks below still stand. */
export default function GuildSimError({ onRetry, retrying }: GuildSimErrorProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" role="alert" data-testid="help-sim-error">
      <p className="font-medium text-amber-700 dark:text-amber-400">{GUILD_SIM_TEXT.problem}</p>
      <button type="button" onClick={onRetry} disabled={retrying} className="min-h-[44px] rounded-md border px-3 font-medium disabled:opacity-50">
        {retrying ? GUILD_SIM_TEXT.retrying : GUILD_SIM_TEXT.retry}
      </button>
    </div>
  );
}
