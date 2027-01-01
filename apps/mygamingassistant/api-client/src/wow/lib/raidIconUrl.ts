/** Where the raid page's pictures are: the bot's icons, and the raid's banner. */

/** One of the bot's icons (`warrior_fury`, `status_late`…); `base` is where the app reaches the icons, `version` the page's `icons_version`. */
export function raidIconUrl(base: string, name: string, version: string): string {
  return `${base}/${encodeURIComponent(name)}.png?v=${encodeURIComponent(version)}`;
}

/** The banner's path on the site (`/api/discord/raid-banners/…`), or null when the page names none or names anything but a path on this site. */
export function raidBannerPath(bannerUrl: string | null): string | null {
  if (bannerUrl === null) return null;
  if (!bannerUrl.startsWith("/") || bannerUrl.startsWith("//") || bannerUrl.startsWith("/\\")) return null;
  return bannerUrl;
}
