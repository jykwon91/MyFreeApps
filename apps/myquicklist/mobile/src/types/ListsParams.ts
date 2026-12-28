/** The Lists tab's route params, as on the web: ?list=<id>&q=<text> (LIST_PARAM, SEARCH_PARAM). */
export interface ListsParams {
  [key: string]: string | undefined;
  list?: string;
  q?: string;
}
