import { useCallback, useEffect, useMemo, useState } from "react";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { useGetCharacterQuery, useGetCompletedQuestsQuery, useGetQuestsInProgressQuery } from "../api/wowCharacterApi";
import { AUCTION_CUT } from "../data/auctionHouse/reagentDemandRules";
import { scorer } from "../gear/rankGear";
import { buildAdvice } from "../lib/advisor/buildAdvice";
import { loadAdvisorData } from "../lib/advisor/loadAdvisorData";
import { characterFullName } from "../lib/character/characterFullName";
import { resolveWeights } from "../scoring/resolveWeights";
import { useAdvisorUploads } from "./useAdvisorUploads";
import { useAuctionPrices } from "./useAuctionPrices";
import { useGearData } from "./useGearData";
import { usePlayerSettings } from "./usePlayerSettings";
import { usePreBisPlan } from "./usePreBisPlan";
import type { Advice } from "../types/advisor/advice";
import type { AdvisorInput } from "../types/advisor/advisorInput";
import type { AdvisorState } from "../types/advisor/advisorState";
import type { GearSettings } from "../types/gearSettings";

type Base = Omit<AdvisorInput, "recipeBook" | "reputation" | "cooldowns" | "recipeList" | "recipeSpells" | "questDetails" | "questLeads" | "services" | "unscoredEffects" | "now">;

interface Built {
  base: Base;
  /** Null when the data the checks need didn't load. */
  result: { advice: Advice; now: number } | null;
}

/** The selected character's advice for the settings' spec: everything the checks read, then the checks. */
export function useAdvisor(settings: GearSettings): AdvisorState {
  const [{ characterSlug }] = usePlayerSettings();
  const sheet = useGetCharacterQuery(characterSlug ?? skipToken);
  const log = useGetQuestsInProgressQuery(characterSlug ?? skipToken);
  const done = useGetCompletedQuestsQuery(characterSlug ?? skipToken);
  const data = useGearData(characterSlug !== null);
  const plan = usePreBisPlan(data, settings);
  const prices = useAuctionPrices();
  const [uploads] = useAdvisorUploads();
  const [built, setBuilt] = useState<Built | null>(null);
  const [attempt, setAttempt] = useState(0);

  const character = sheet.data && sheet.data.slug === characterSlug ? sheet.data : undefined;
  // A failed quest, price or completed read is "not checked", not a reason to show nothing.
  const waiting = log.isLoading || done.isLoading || prices.status === "loading";

  // Both states are fresh objects on each render; what they hold isn't.
  const gearData = data.status === "ready" ? data : null;
  const preBis = plan.status === "ready" ? plan.plan : null;

  const base = useMemo<Base | null>(() => {
    if (!character || !gearData || !preBis || waiting) return null;
    const score = scorer(settings, false);
    const { weights } = resolveWeights({ classId: settings.classId, specId: settings.specId, bracket: "level60", currentHitPct: null });
    return {
      character,
      settings,
      items: new Map(gearData.list.items.map((item) => [item.id, item])),
      itemList: gearData.list.items,
      gear: gearData.gear,
      score: (item) => score(item, gearData.list.clientBuild),
      weights,
      plan: preBis,
      prices: prices.prices,
      cut: AUCTION_CUT[prices.faction],
      bags: uploads.bags[characterFullName(character).toLowerCase()] ?? null,
      log: uploads.log,
      quests: log.data?.quests ?? null,
      completed: done.data ? new Set(done.data.quest_ids) : null,
    };
  }, [character, gearData, preBis, waiting, settings, prices.prices, prices.faction, uploads, log.data, done.data]);

  useEffect(() => {
    if (!base) return;
    let live = true;
    loadAdvisorData(base).then(
      (loaded) => {
        const now = Date.now();
        if (live) setBuilt({ base, result: { advice: buildAdvice({ ...base, ...loaded, now }), now } });
      },
      (error: unknown) => {
        console.warn("Advisor data didn't load", error);
        if (live) setBuilt({ base, result: null });
      },
    );
    return () => {
      live = false;
    };
  }, [base, attempt]);

  const retry = useCallback(() => {
    setBuilt(null);
    setAttempt((n) => n + 1);
    if (sheet.isError) void sheet.refetch();
  }, [sheet]);

  if (characterSlug === null) return { status: "no-character" };
  if (!character && sheet.isError) return { status: "error", retry, retrying: sheet.isFetching };
  if (data.status === "error") return { status: "error", retry: data.retry, retrying: data.retrying };
  if (plan.status === "error") return { status: "error", retry: plan.retry, retrying: plan.retrying };
  // While a newer input is being worked out, the last advice for this character stays up.
  if (!built || !character || built.base.character.slug !== character.slug) return { status: "loading" };
  if (!built.result) return { status: "error", retry, retrying: false };
  const { advice, now } = built.result;
  return {
    status: "ready",
    advice,
    freshness: {
      lastLogin: built.base.character.last_login,
      pricesAt: built.base.prices?.sourceUpdatedAt ?? null,
      bagsAt: built.base.bags?.savedAt ?? null,
      logAt: built.base.log?.savedAt ?? null,
      now,
    },
  };
}
