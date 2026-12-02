/**
 * The short name a utility's chip carries and where it sorts within a zone, keyed by the backend slug.
 * Smoke, Flash, Molotov, then HE; a utility that isn't here keeps the server's name and sorts last.
 */
export const UTILITY_LABELS: Readonly<Record<string, { label: string; sortOrder: number }>> = {
  smoke: { label: "Smoke", sortOrder: 0 },
  flash: { label: "Flash", sortOrder: 1 },
  molotov: { label: "Molotov", sortOrder: 2 },
  grenade: { label: "HE", sortOrder: 3 },
  recon: { label: "Recon", sortOrder: 5 },
  shock: { label: "Shock", sortOrder: 6 },
};

/** Named for a lineup that has no utility type at all. */
export const NO_UTILITY_LABEL = "Utility";
