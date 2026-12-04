import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import HunterPetsContent from "@/games/wow-forever/components/hunterPets/HunterPetsContent";
import HunterPetsNote from "@/games/wow-forever/components/hunterPets/HunterPetsNote";
import HunterPetsSkeleton from "@/games/wow-forever/components/hunterPets/HunterPetsSkeleton";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { HUNTER_PETS_STATUS } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsConfig";
import { useDocumentTitle } from "@/games/wow-forever/hooks/useDocumentTitle";
import { countSeenBeasts } from "@mygamingassistant/api-client/wow/lib/hunterPets/countSeenBeasts";
import { useHunterPets } from "@mygamingassistant/api-client/wow/hooks/useHunterPets";
import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";

/** /wow-forever/hunter-pets — pet families, pet abilities with every rank, and the beasts that can be tamed. */
export default function WowHunterPetsPage() {
  useDocumentTitle(HUNTER_PETS_COPY.documentTitle);
  const state = useHunterPets();
  const data = state.status === HUNTER_PETS_STATUS.ready ? state.data : null;
  return (
    <div className="p-4 sm:p-8 space-y-4 max-w-4xl">
      <WowPageHeader
        title={HUNTER_PETS_COPY.title}
        subtitle={HUNTER_PETS_COPY.subtitle}
        backTo="/wow-forever"
        backLabel="Back to WoW Forever"
      />
      <HunterPetsNote seenCount={data ? countSeenBeasts(data.beasts) : null} />
      {state.status === HUNTER_PETS_STATUS.error ? (
        <LoadErrorRetry message={HUNTER_PETS_COPY.loadError} onRetry={state.retry} retrying={state.retrying} />
      ) : null}
      {data ? <HunterPetsContent data={data} /> : null}
      {state.status === HUNTER_PETS_STATUS.loading ? <HunterPetsSkeleton /> : null}
    </div>
  );
}
