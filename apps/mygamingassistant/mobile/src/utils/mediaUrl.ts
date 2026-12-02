import { WEB_BASE_URL } from "../constants/api";

/**
 * A picture's address as the phone can load it. The server gives a map's minimap as a path on the website
 * ("/minimaps/cs2/ancient.png"), which the website's pages resolve themselves; a full address is left as it is, and one with only a host ("//cdn.example/x.png") takes the website's scheme.
 */
export function resolveMediaUrl(url: string | null | undefined, baseUrl: string = WEB_BASE_URL): string | null {
  if (!url) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return url;
  if (url.startsWith("//")) return `${new URL(baseUrl).protocol}${url}`;
  return `${baseUrl.replace(/\/+$/, "")}/${url.replace(/^\/+/, "")}`;
}
