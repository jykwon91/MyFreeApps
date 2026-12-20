import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";

/** The question the food screen is asking ("?lvl=35&act=raid"), to carry to a food's page, which reads the same level, class and activity. Empty when it asks none. */
export function useFoodLinkSearch(): string {
  const [params] = useWowSearchParams();
  const query = params.toString();
  return query ? `?${query}` : "";
}
