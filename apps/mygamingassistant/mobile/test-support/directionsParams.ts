import { directionsHref } from "@mygamingassistant/api-client/wow/food/recipeSources";

/** The search params the World Map opens with for a Directions link to `spot`: exactly what the shared builder writes, so a wrong spot or zone fails. */
export function directionsParams(spot: { zoneId: number; x: number; y: number }): { to: string; dir: string } {
  const params = new URL(directionsHref(spot), "https://example.test").searchParams;
  return { to: params.get("to") ?? "", dir: params.get("dir") ?? "" };
}
