import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { HUNTER_PETS_SKELETON_FAMILIES, HUNTER_PETS_SKELETON_ROWS } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsConfig";
import { LoadingRegion, useTheme } from "@platform/mobile";
import type { PetsView } from "../../../types/PetsView";
import AbilitiesSkeleton from "./AbilitiesSkeleton";
import BeastsSkeleton from "./BeastsSkeleton";
import FamiliesSkeleton from "./FamiliesSkeleton";

/** Stands in for the list that was asked for, in its shape. */
export default function HunterPetsSkeleton({ view }: { view: PetsView }) {
  const { spacing } = useTheme();
  return (
    <LoadingRegion label={HUNTER_PETS_COPY.loading} style={{ gap: spacing.lg }}>
      {view === "families" ? <FamiliesSkeleton rows={HUNTER_PETS_SKELETON_FAMILIES} /> : null}
      {view === "abilities" ? <AbilitiesSkeleton rows={HUNTER_PETS_SKELETON_FAMILIES} /> : null}
      {view === "beasts" ? <BeastsSkeleton rows={HUNTER_PETS_SKELETON_ROWS} /> : null}
    </LoadingRegion>
  );
}
