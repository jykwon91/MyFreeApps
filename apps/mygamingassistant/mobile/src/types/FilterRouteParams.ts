/** The map filters as address params: a missing one means "not filtered". A type, not an interface, so it can be handed to setParams. */
export type FilterRouteParams = {
  side: string | undefined;
  util: string | undefined;
  zone: string | undefined;
  agent: string | undefined;
};
