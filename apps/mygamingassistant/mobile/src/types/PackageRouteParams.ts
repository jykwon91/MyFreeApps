/** The package filters as address params: a missing one means "not filtered". A type, not an interface, so it can be handed to setParams. */
export type PackageRouteParams = {
  game: string | undefined;
  map: string | undefined;
  side: string | undefined;
};
