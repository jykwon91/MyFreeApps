import type { RaidPage } from "@mygamingassistant/api-client/wow/types/raid";

/** The last raid read for a link, kept on screen while a newer read is on its way or has failed. */
export interface RaidKept {
  webId: string;
  page: RaidPage;
  fetchedAt: number | undefined;
}
