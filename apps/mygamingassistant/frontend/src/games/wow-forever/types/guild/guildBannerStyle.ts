import type { WowSymbolName } from "@/games/wow-forever/types/wowSymbolName";

/** A faction's banner: its gradient and emblem. */
export interface GuildBannerStyle {
  gradient: string;
  emblem: WowSymbolName;
}
