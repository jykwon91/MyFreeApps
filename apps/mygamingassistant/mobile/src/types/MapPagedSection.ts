import type { MAP_PAGE_SIZES } from "@mygamingassistant/api-client/wow/data/worldMap/mapListPageSizes";

/** The List tab's sections that show a page at a time. */
export type MapPagedSection = keyof typeof MAP_PAGE_SIZES;
