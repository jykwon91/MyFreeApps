import type { CLASSES_PATH } from "@mygamingassistant/api-client/wow/data/classes/classesConfig";
import type { SPELLBOOK_PATH } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookConfig";

/** The pages that list the classes, each with a page per class under it. */
export type ClassListPath = typeof CLASSES_PATH | typeof SPELLBOOK_PATH;
