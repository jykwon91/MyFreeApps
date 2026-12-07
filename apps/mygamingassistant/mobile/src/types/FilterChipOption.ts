import type { ChipOption } from "@mygamingassistant/api-client/types/chipOption";

/** A filter chip, which can be dimmed and unavailable. */
export interface FilterChipOption extends ChipOption {
  disabled?: boolean;
}
