/**
 * What the Capture and Lists screens say, written out (not imported from the
 * api-client's copy) so a spec fails when the words change.
 */
export const CAPTURE_FIELD = "What's on your mind?";
export const SAVE = "Save";
export const SAVING = "Saving…";
export const SAVED = "Saved.";
export const SAVE_FAILED = "Couldn't save. Your note is still in the box, so press Save to try again.";
export const JUST_CAPTURED = "Just captured";

export const SORTING = "Sorting…";
export const STILL_SORTING = "Still sorting";
export const UNSORTED_CHIP = "Unsorted";
export const CHOOSE_A_LIST = "Unsorted · choose a list";
export const TRY_SORTING_AGAIN = "Try sorting again";
export const LEFT_IN_UNSORTED = "Left in Unsorted.";
export const filedIn = (list: string) => `Filed in ${list}.`;
export const moveMenu = (chip: string) => `${chip}: move to another list`;

export const MOVE_FAILED = "Couldn't move it. Try again.";
export const movedTo = (list: string) => `Moved to ${list}.`;
export const DELETED = "Deleted.";
export const DELETE_ITEM = "Delete…";
export const DELETE_TITLE = "Delete this note?";
export const DELETE_CONFIRM = "Delete";
export const ADD_TAG = "+ Tag";
export const tagMenu = (label: string) => `Choose what this is: ${label}`;
export const doneBox = (text: string) => `Done: ${text}`;
export const SHOW_DONE = "Show done";

export const LISTS_TABS = "Your lists";
/** A tab's text and accessible name: its count badge reads "open" to screen readers. */
export const tabText = (list: string, openCount: number) => `${list} ${openCount} open`;
export const SEARCH_ALL = "Search all lists";
export const CLEAR_SEARCH = "Clear search";
export const LOADING_LISTS = "Loading your lists…";
export const LISTS_LOAD_FAILED = "Couldn't load your lists.";
export const TRY_AGAIN = "Try again";
export const NOTHING_HERE = "Nothing here yet";
export const NOTHING_HERE_BODY = "Jot something on Capture and I'll file it here.";
export const ALL_SORTED = "All sorted";
export const ALL_DONE = "All done";
export const LISTS_HEADING = "Lists";
export const CAPTURE_PLACEHOLDER = "Jot it down…";
export const noResults = (q: string) => `No notes match "${q}".`;
export const LOAD_MORE = "Load more";
