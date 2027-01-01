import type { WowSymbolName } from "../wowSymbolName";

/** A faction's banner: its gradient and emblem. */
export interface GuildBannerStyle {
  /** The website's Tailwind gradient classes. */
  gradient: string;
  /** The gradient's middle colour, for a screen that draws the banner flat; a test holds it to the gradient. White on it is 4.5:1 or better. */
  color: string;
  emblem: WowSymbolName;
}
