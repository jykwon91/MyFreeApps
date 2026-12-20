import { useMemo } from "react";
import { Link } from "react-router-dom";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import LevelUnlockLadder from "@/games/wow-forever/components/trainers/LevelUnlockLadder";
import TrainerNpcSection from "@/games/wow-forever/components/trainers/TrainerNpcSection";
import TrainersSkeleton from "@/games/wow-forever/components/trainers/TrainersSkeleton";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { SPELLBOOK_PATH } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookConfig";
import { CLASS_EXTRA_TRAINERS, TRAINERS_COPY } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import { SERVICE_KIND } from "@mygamingassistant/api-client/wow/data/worldMap/serviceKinds";
import { playerFactionLabel } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import { useSpellbookClass } from "@mygamingassistant/api-client/wow/hooks/useSpellbookClass";
import { useTrainerServices } from "@mygamingassistant/api-client/wow/hooks/useTrainerServices";
import { demonUnlocks, levelUnlocks } from "@mygamingassistant/api-client/wow/lib/trainers/levelUnlocks";
import { serviceTrainers } from "@mygamingassistant/api-client/wow/lib/trainers/serviceTrainers";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface ClassTrainersViewProps {
  classId: WowClassId;
  className: string;
  faction: PlayerFaction;
  level: number | null;
  zoneId: number | null;
}

/** A class: what it can learn at each level (Forever's files), then where its trainers stand (Classic). */
export default function ClassTrainersView({ classId, className, faction, level, zoneId }: ClassTrainersViewProps) {
  const book = useSpellbookClass(classId);
  const services = useTrainerServices();
  const bookData = book.status === "ready" ? book.data : null;
  const servicesData = services.status === "ready" ? services.data : null;
  const extra = CLASS_EXTRA_TRAINERS[classId];
  const ladder = useMemo(() => (bookData ? levelUnlocks(bookData) : []), [bookData]);
  const demonLadder = useMemo(() => (bookData ? demonUnlocks(bookData.demons) : []), [bookData]);
  const classTrainers = useMemo(
    () => (servicesData ? serviceTrainers(servicesData, SERVICE_KIND.classTrainer, classId, faction) : []),
    [servicesData, classId, faction],
  );
  const extraTrainers = useMemo(
    () => (servicesData && extra ? serviceTrainers(servicesData, extra.kind, null, faction) : []),
    [servicesData, extra, faction],
  );
  if (book.status === "loading" || services.status === "loading") return <TrainersSkeleton />;
  if (book.status === "error") return <LoadErrorRetry message={TRAINERS_COPY.spellsFailed} onRetry={book.retry} retrying={book.retrying} />;
  if (services.status === "error") {
    return <LoadErrorRetry message={TRAINERS_COPY.trainersFailed} onRetry={services.retry} retrying={services.retrying} />;
  }
  const factionName = playerFactionLabel(faction);
  return (
    <div className="space-y-6">
      <section className="space-y-3" aria-labelledby="trainers-unlocks">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 id="trainers-unlocks" className="text-lg font-semibold">
            {TRAINERS_COPY.unlocksHeading}
          </h2>
          <Link to={`${SPELLBOOK_PATH}/${classId}`} className="inline-flex items-center text-sm underline underline-offset-2 min-h-[44px]">
            {TRAINERS_COPY.spellDetails}
          </Link>
        </div>
        <p className="text-sm text-muted-foreground">
          {TRAINERS_COPY.unlocksSource(book.data.clientBuild)}
        </p>
        <LevelUnlockLadder ladder={ladder} level={level} />
      </section>
      {demonLadder.length ? (
        <section className="space-y-3" aria-labelledby="trainers-demons">
          <h2 id="trainers-demons" className="text-lg font-semibold">
            {TRAINERS_COPY.demonsHeading}
          </h2>
          <p className="text-sm text-muted-foreground">
            {TRAINERS_COPY.demonsSource(book.data.clientBuild)}
          </p>
          <LevelUnlockLadder ladder={demonLadder} level={level} />
        </section>
      ) : null}
      <section className="space-y-3" aria-labelledby="trainers-where">
        <h2 id="trainers-where" className="text-lg font-semibold">
          {TRAINERS_COPY.whereHeading}
        </h2>
        <TrainerNpcSection
          name={className}
          trainers={classTrainers}
          zoneId={zoneId}
          emptyMessage={TRAINERS_COPY.noClassTrainers(factionName, className)}
        />
        {extra ? (
          <TrainerNpcSection
            name={extra.name}
            trainers={extraTrainers}
            zoneId={zoneId}
            emptyMessage={TRAINERS_COPY.noExtraTrainers(extra.name, factionName)}
          />
        ) : null}
      </section>
    </div>
  );
}
