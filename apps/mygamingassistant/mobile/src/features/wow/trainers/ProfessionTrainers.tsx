import { playerFactionLabel } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import { PROFESSION_PARAM, type GuideProfession } from "@mygamingassistant/api-client/wow/data/professions/professionPicker";
import { PROFESSION_SERVICE_TAG, TRAINER_PARAM } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import { SERVICE_KIND } from "@mygamingassistant/api-client/wow/data/worldMap/serviceKinds";
import { useMyProfession } from "@mygamingassistant/api-client/wow/hooks/useMyProfession";
import { useTrainerServices } from "@mygamingassistant/api-client/wow/hooks/useTrainerServices";
import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { isCraftingProfession } from "@mygamingassistant/api-client/wow/lib/guideProfession";
import { recipeMarks } from "@mygamingassistant/api-client/wow/lib/trainers/markTrainerRecipes";
import { professionRankSteps } from "@mygamingassistant/api-client/wow/lib/trainers/professionRankSteps";
import { parseTrainerParam, selectedTrainerName } from "@mygamingassistant/api-client/wow/lib/trainers/selectedTrainer";
import { serviceTrainers } from "@mygamingassistant/api-client/wow/lib/trainers/serviceTrainers";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { SectionError, useTheme } from "@platform/mobile";
import { useRouter } from "expo-router";
import { useCallback, useMemo } from "react";
import { Text, View } from "react-native";
import { PROFESSIONS_PAGE_PATH } from "../../../constants/wowProfessions";
import { TRAINER_PUSHED_PARAM, TRAINER_PUSHED_VALUE, TRAINER_TEST_IDS, TRAINERS_MESSAGES } from "../../../constants/wowTrainers";
import { SelectTrainerContext } from "../shared/SelectTrainerContext";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import MyProfessionLine from "./MyProfessionLine";
import RankCard from "./RankCard";
import TrainerNpcSection from "./TrainerNpcSection";
import TrainerRecipesPanel from "./TrainerRecipesPanel";
import TrainersSkeleton from "./TrainersSkeleton";

interface ProfessionTrainersProps {
  profession: GuideProfession;
  label: string;
  faction: PlayerFaction;
  zoneId: number | null;
}

/** A profession: each rank and what it needs, then every trainer for your faction. */
export default function ProfessionTrainers({ profession, label, faction, zoneId }: ProfessionTrainersProps) {
  const { colors, spacing, fontSize } = useTheme();
  const services = useTrainerServices();
  const servicesData = services.status === "ready" ? services.data : null;
  const steps = useMemo(() => professionRankSteps(profession), [profession]);
  const trainers = useMemo(
    () => (servicesData ? serviceTrainers(servicesData, SERVICE_KIND.professionTrainer, PROFESSION_SERVICE_TAG[profession], faction) : []),
    [servicesData, profession, faction],
  );

  const craftingProfession: CraftingProfession | null = isCraftingProfession(profession) ? profession : null;
  const myState = useMyProfession(craftingProfession, faction);
  const marks = useMemo(() => recipeMarks(myState), [myState]);

  const [params, setParams] = useWowSearchParams();
  const selectedNpcId = parseTrainerParam(params.get(TRAINER_PARAM));
  const trainerLabel = useMemo(() => (selectedNpcId === null ? null : selectedTrainerName(selectedNpcId, trainers, steps, faction)), [selectedNpcId, trainers, steps, faction]);
  // Opening a trainer pushes the page again with ?trainer= (and the marker), so Back closes it and a second Back leaves the page.
  // Another trainer opened from there replaces it in place, so one Back (or the X) still ends with none open.
  // A trainer from a link has no entry of its own to go back to: closing it rewrites the query in place.
  const router = useRouter();
  const wasPushed = params.has(TRAINER_PUSHED_PARAM);
  const selectTrainer = useCallback(
    (npcId: number) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set(TRAINER_PARAM, String(npcId));
          next.set(TRAINER_PUSHED_PARAM, TRAINER_PUSHED_VALUE);
          return next;
        },
        { replace: wasPushed },
      ),
    [setParams, wasPushed],
  );
  const closeTrainer = useCallback(() => {
    if (wasPushed) {
      router.back();
      return;
    }
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(TRAINER_PARAM);
        return next;
      },
      { replace: true },
    );
  }, [router, setParams, wasPushed]);

  const factionName = playerFactionLabel(faction);

  if (services.status === "error") {
    return <SectionError isRetrying={services.retrying} message={TRAINERS_MESSAGES.trainersFailed} onRetry={services.retry} retryLabel={TRAINERS_MESSAGES.retry} retryingLabel={TRAINERS_MESSAGES.retrying} />;
  }
  if (!servicesData) return <TrainersSkeleton isCrafting={craftingProfession !== null} kind="profession" />;

  return (
    <SelectTrainerContext.Provider value={craftingProfession ? selectTrainer : null}>
      <View style={{ gap: spacing.xl }}>
        {selectedNpcId !== null && craftingProfession ? (
          <TrainerRecipesPanel key={selectedNpcId} marks={marks} npcId={selectedNpcId} onClose={closeTrainer} profession={craftingProfession} trainerName={trainerLabel ?? label} />
        ) : null}
        <View style={{ gap: spacing.md }} testID={TRAINER_TEST_IDS.ranks}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
            {TRAINERS_MESSAGES.ranksHeading}
          </Text>
          <WowLink href={`${PROFESSIONS_PAGE_PATH}?${PROFESSION_PARAM}=${profession}`}>{(open) => (
              <View testID={TRAINER_TEST_IDS.link}>
                <TextLink label={TRAINERS_MESSAGES.guideLink(label)} onPress={open} />
              </View>
            )}</WowLink>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={TRAINER_TEST_IDS.note}>
            {TRAINERS_MESSAGES.ranksSource}
          </Text>
          {craftingProfession ? <MyProfessionLine pageFactionLabel={factionName} professionLabel={label} state={myState} /> : null}
          {steps.map((step) => (
            <RankCard faction={faction} factionName={factionName} key={step.name} professionLabel={label} recipes={craftingProfession ? { profession: craftingProfession, steps, trainers, marks } : undefined} step={step} zoneId={zoneId} />
          ))}
        </View>
        <View style={{ gap: spacing.md }} testID={TRAINER_TEST_IDS.where}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
            {TRAINERS_MESSAGES.whereHeading}
          </Text>
          <TrainerNpcSection emptyMessage={TRAINERS_MESSAGES.noProfessionTrainers(label, factionName)} name={label} trainers={trainers} zoneId={zoneId} />
        </View>
      </View>
    </SelectTrainerContext.Provider>
  );
}
