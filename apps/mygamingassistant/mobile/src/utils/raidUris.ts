import { RAID_ICON_BASE } from "@mygamingassistant/api-client/wow/data/raidPage";
import { raidBannerPath, raidIconUrl } from "@mygamingassistant/api-client/wow/lib/raidIconUrl";
import { WEB_BASE_URL } from "../constants/api";

/** One of the bot's icons, whole address: the site serves them. */
export function raidIconUri(name: string, version: string): string {
  return raidIconUrl(`${WEB_BASE_URL}${RAID_ICON_BASE}`, name, version);
}

/** The raid's banner, whole address; null when the page names none or anything but a path on the site. */
export function raidBannerUri(bannerUrl: string | null): string | null {
  const path = raidBannerPath(bannerUrl);
  if (path === null) return null;
  return `${WEB_BASE_URL}${path}`;
}
