/** What "Refresh now" on the guild page knows: asked for and waiting, how long until it works again, and how to ask. */
export interface GuildRefresh {
  /** The refresh was asked for and the page is waiting for it to finish. */
  isRefreshing: boolean;
  /** Milliseconds until "Refresh now" works again; 0 when it does. */
  cooldownLeft: number;
  refresh: () => Promise<void>;
}
