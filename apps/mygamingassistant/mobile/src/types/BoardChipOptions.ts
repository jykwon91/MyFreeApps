import type { ChipOption } from "@mygamingassistant/api-client/types/chipOption";

/** The choices in the filters sheet, one row each. */
export interface BoardChipOptions {
  agents: readonly ChipOption[];
  utilities: readonly ChipOption[];
  zones: readonly ChipOption[];
}
