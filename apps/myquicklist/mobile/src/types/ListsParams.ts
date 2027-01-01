/** The Lists tab's route params, as on the web: ?list=<id>&q=<text> (LIST_PARAM, SEARCH_PARAM), plus what widget links add (see useListLinks). */
export interface ListsParams {
  [key: string]: string | undefined;
  list?: string;
  q?: string;
  /** A list named by a widget link, until the lists load and it becomes `list`. */
  name?: string;
  /** focus=search from a widget link, cleared once the search field has the cursor. */
  focus?: string;
}
