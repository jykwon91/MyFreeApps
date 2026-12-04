import { useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import MyProfessionLine from "@/games/wow-forever/components/trainers/MyProfessionLine";
import ProfessionRankCard from "@/games/wow-forever/components/trainers/ProfessionRankCard";
import TrainerNpcSection from "@/games/wow-forever/components/trainers/TrainerNpcSection";
import TrainerRecipesPanel from "@/games/wow-forever/components/trainers/TrainerRecipesPanel";
import TrainersSkeleton from "@/games/wow-forever/components/trainers/TrainersSkeleton";
import { playerFactionLabel } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import { PROFESSION_PARAM, type GuideProfession } from "@mygamingassistant/api-client/wow/data/professions/professionPicker";
import { PROFESSION_SERVICE_TAG } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import { SERVICE_KIND } from "@mygamingassistant/api-client/wow/data/worldMap/serviceKinds";
import { useMyProfession } from "@mygamingassistant/api-client/wow/hooks/useMyProfession";
import { useTrainerServices } from "@mygamingassistant/api-client/wow/hooks/useTrainerServices";
import { isCraftingProfession } from "@mygamingassistant/api-client/wow/lib/guideProfession";
import { recipeMarks } from "@mygamingassistant/api-client/wow/lib/trainers/markTrainerRecipes";
import { professionRankSteps } from "@mygamingassistant/api-client/wow/lib/trainers/professionRankSteps";
import { serviceTrainers } from "@mygamingassistant/api-client/wow/lib/trainers/serviceTrainers";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useLiveSearchParams } from "@platform/ui";

/** URL param that holds the selected trainer NPC id. */
export const TRAINER_PARAM = "trainer";

interface ProfessionTrainersViewProps {
  profession: GuideProfession;
  label: string;
  faction: PlayerFaction;
  zoneId: number | null;
}

/** A profession: each rank and what it needs, then every trainer for your faction. */
export default function ProfessionTrainersView({ profession, label, faction, zoneId }: ProfessionTrainersViewProps) {
  const services = useTrainerServices();
  const servicesData = services.status === "ready" ? services.data : null;
  const steps = useMemo(() => professionRankSteps(profession), [profession]);
  const trainers = useMemo(
    () => (servicesData ? serviceTrainers(servicesData, SERVICE_KIND.professionTrainer, PROFESSION_SERVICE_TAG[profession], faction) : []),
    [servicesData, profession, faction],
  );

  const craftingProfession: CraftingProfession | null = isCraftingProfession(profession) ? profession : null;
  const isCrafting = craftingProfession !== null;
  const myState = useMyProfession(craftingProfession, faction);
  const marks = useMemo(() => recipeMarks(myState), [myState]);

  const [params, setParams] = useLiveSearchParams();
  const selectedNpcId = parseTrainerParam(params.get(TRAINER_PARAM));

  // The selected trainer's display name: the services list first, then the rank trainers.
  const selectedTrainerName = useMemo(() => {
    if (selectedNpcId === null) return null;
    const fromServices = trainers.find((t) => t.npcId === selectedNpcId)?.name;
    if (fromServices) return fromServices;
    for (const step of steps) {
      const rank = step.craftingRank?.trainers;
      const fromRank = rank?.kind === "list" ? rank.trainers[faction].find((t) => t.npcId === selectedNpcId)?.name : undefined;
      if (fromRank) return fromRank;
    }
    return `Trainer ${selectedNpcId}`;
  }, [selectedNpcId, trainers, steps, faction]);

  const handleSelectTrainer = useCallback(
    (npcId: number) => {
      setParams(
        (prev) => {
          const out = new URLSearchParams(prev);
          out.set(TRAINER_PARAM, String(npcId));
          return out;
        },
        { replace: false }, // push history so Back returns to the list
      );
    },
    [setParams],
  );

  const handleClose = useCallback(() => {
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev);
        out.delete(TRAINER_PARAM);
        return out;
      },
      { replace: false },
    );
  }, [setParams]);

  const onSelectTrainer = isCrafting ? handleSelectTrainer : undefined;

  if (services.status === "loading") return <TrainersSkeleton />;
  if (services.status === "error") {
    return <LoadErrorRetry message="Couldn't load the trainers." onRetry={services.retry} retrying={services.retrying} />;
  }

  return (
    <div className="space-y-6">
      {/* Trainer recipes panel (shown when a trainer is selected) */}
      {selectedNpcId !== null && craftingProfession ? (
        <TrainerRecipesPanel
          key={selectedNpcId}
          npcId={selectedNpcId}
          trainerName={selectedTrainerName ?? label}
          profession={craftingProfession}
          onClose={handleClose}
          marks={marks}
        />
      ) : null}

      <section className="space-y-3" aria-labelledby="trainers-ranks">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 id="trainers-ranks" className="text-lg font-semibold">
            Ranks: what each one needs and teaches
          </h2>
          <Link
            to={`/wow-forever/professions?${PROFESSION_PARAM}=${profession}`}
            className="inline-flex items-center text-sm underline underline-offset-2 min-h-[44px]"
          >
            {label} guide: fastest route to 300
          </Link>
        </div>
        <p className="text-sm text-muted-foreground">Skill numbers and levels are Classic's unless Forever has confirmed them.</p>
        {isCrafting ? <MyProfessionLine state={myState} professionLabel={label} pageFactionLabel={playerFactionLabel(faction)} /> : null}
        <ul className="space-y-2">
          {steps.map((step) => (
            <ProfessionRankCard
              key={step.name}
              step={step}
              professionLabel={label}
              faction={faction}
              zoneId={zoneId}
              onSelectTrainer={onSelectTrainer}
              recipes={craftingProfession ? { profession: craftingProfession, steps, trainers, marks } : undefined}
            />
          ))}
        </ul>
      </section>
      <section className="space-y-3" aria-labelledby="trainers-where">
        <h2 id="trainers-where" className="text-lg font-semibold">
          Where to train
        </h2>
        <TrainerNpcSection
          name={label}
          trainers={trainers}
          zoneId={zoneId}
          emptyMessage={`No ${label} trainers for ${playerFactionLabel(faction)} in our trainer data (Classic).`}
          onSelectTrainer={onSelectTrainer}
        />
      </section>
    </div>
  );
}

function parseTrainerParam(raw: string | null): number | null {
  if (raw === null) return null;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}
