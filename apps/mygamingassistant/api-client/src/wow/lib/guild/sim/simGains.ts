import { GUILD_SIM_TEXT, SIM_METRIC_NAMES } from "../../../data/guild/guildSimConfig";
import type { SimGain } from "../../../types/guild/sim/simGain";
import type { SimMetric } from "../../../types/guild/sim/simMetric";
import type { SimVerdict } from "../../../types/guild/sim/simVerdict";

function percent(share: number): string {
  return `${(Math.abs(share) * 100).toFixed(1)}%`;
}

/** Survival is decided on deaths, and on damage taken when deaths don't differ (the runner's rule). */
function survivalText({ outcome, gain, comparisons }: SimMetric): string {
  const byDeaths = comparisons.some((c) => c.measure === "deaths" && c.outcome !== "same");
  if (gain === null) return outcome === "better" ? GUILD_SIM_TEXT.better("survival") : GUILD_SIM_TEXT.worse("survival");
  if (byDeaths) return outcome === "better" ? GUILD_SIM_TEXT.fewerDeaths(percent(gain)) : GUILD_SIM_TEXT.moreDeaths(percent(gain));
  return outcome === "better" ? GUILD_SIM_TEXT.lessDamage(percent(gain)) : GUILD_SIM_TEXT.moreDamage(percent(gain));
}

function gainText(metric: SimMetric, verdict: SimVerdict): string {
  const name = SIM_METRIC_NAMES[metric.id];
  const { outcome, gain } = metric;
  // An enchant judged no upgrade is shown for an empty slot: what it does gain, under the threshold, is told.
  if (outcome === "same" && verdict === "not_upgrade" && gain !== null && gain > 0 && percent(gain) !== percent(0)) {
    return GUILD_SIM_TEXT.smallGain(percent(gain), name);
  }
  if (outcome === "same") return GUILD_SIM_TEXT.noChange(name);
  if (metric.id === "survival") return survivalText(metric);
  if (gain === null) return outcome === "better" ? GUILD_SIM_TEXT.better(name) : GUILD_SIM_TEXT.worse(name);
  return `${outcome === "better" ? "+" : "−"}${percent(gain)} ${name}`;
}

/** Each number the member's role is judged on, in words. */
export function simGains(metrics: readonly SimMetric[], verdict: SimVerdict): SimGain[] {
  return metrics.map((metric) => ({ text: gainText(metric, verdict), outcome: metric.outcome }));
}
