import clsx from "clsx";
import GuildSimAssumptions from "@/games/wow-forever/components/guild/GuildSimAssumptions";
import { GUILD_RESIST_TEXT, RESIST_SCHOOL_LABELS } from "@mygamingassistant/api-client/wow/data/guild/guildResistConfig";
import { GUILD_SIM_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import { formatShortDay } from "@mygamingassistant/api-client/wow/lib/guild/formatShortDay";
import { simAssumptions } from "@mygamingassistant/api-client/wow/lib/guild/sim/simAssumptions";
import { simGains } from "@mygamingassistant/api-client/wow/lib/guild/sim/simGains";
import { simSourceNames } from "@mygamingassistant/api-client/wow/lib/guild/sim/simSourceNames";
import type { GuildMatchSim } from "@mygamingassistant/api-client/wow/types/guild/sim/guildMatchSim";
import type { SimDirection } from "@mygamingassistant/api-client/wow/types/guild/sim/simDirection";

const GAIN_STYLE: Readonly<Record<SimDirection, string>> = {
  better: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  worse: "bg-red-500/15 text-red-700 dark:text-red-400",
  same: "bg-muted text-muted-foreground",
};

/** A simulated option's gain per judged number, what was assumed or left out, and when it was computed. */
export default function GuildMatchSimDetails({ sim, needs }: { sim: GuildMatchSim; needs: string | null }) {
  const assumptions = simAssumptions(sim.notCounted.assumptions, needs);
  const leftOut = [
    ...sim.notCounted.gained.map((effect) => ({ label: GUILD_SIM_TEXT.notCounted, effect })),
    ...sim.notCounted.lost.map((effect) => ({ label: GUILD_SIM_TEXT.notCountedLost, effect })),
  ];
  const { gained, lost } = sim.notCounted.assumed;
  return (
    <div className="space-y-1" data-testid="guild-match-sim">
      {sim.resistance && (
        <p className="text-xs font-semibold" data-testid="guild-match-sim-resistance">
          {GUILD_RESIST_TEXT.resistance(RESIST_SCHOOL_LABELS[sim.resistance.school], sim.resistance.worn, sim.resistance.after)}
        </p>
      )}
      <ul className="flex flex-wrap gap-1" data-testid="guild-match-sim-gains">
        {sim.verdict === "trade_off" && (
          <li className="rounded-full border border-amber-500/60 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
            {GUILD_SIM_TEXT.tradeOff}
          </li>
        )}
        {simGains(sim.metrics, sim.verdict).map((gain) => (
          <li key={gain.text} className={clsx("rounded-full px-2 py-0.5 text-xs font-semibold", GAIN_STYLE[gain.outcome])}>
            {gain.text}
          </li>
        ))}
      </ul>
      {assumptions.map((assumption) => (
        <p key={assumption} className="text-xs text-muted-foreground" data-testid="guild-match-sim-assumption">
          {GUILD_SIM_TEXT.assumes}: {assumption}
        </p>
      ))}
      <GuildSimAssumptions
        summary={GUILD_SIM_TEXT.assumedByChange(simSourceNames([...gained, ...lost]))}
        gained={gained}
        lost={lost}
      />
      {leftOut.map(({ label, effect }) => (
        <p key={`${label}-${effect.source}-${effect.text}`} className="break-words text-xs text-amber-700 dark:text-amber-400" data-testid="guild-match-sim-left-out">
          {label}: {effect.source}, {effect.text}
        </p>
      ))}
      <p className="text-xs text-muted-foreground">{GUILD_SIM_TEXT.simulatedOn(formatShortDay(sim.computedAt.slice(0, 10)))}</p>
    </div>
  );
}
