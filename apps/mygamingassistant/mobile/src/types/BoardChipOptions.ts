import type { AgentGroup } from "@mygamingassistant/api-client/types/agentGroup";
import type { ChipOption } from "@mygamingassistant/api-client/types/chipOption";

/** The choices in the filters sheet, one row each. */
export interface BoardChipOptions {
  agents: readonly ChipOption[];
  /** The same agents by role, the way the sheet lists them. */
  agentGroups: readonly AgentGroup[];
  utilities: readonly ChipOption[];
  /** The utilities to carry this round: the same choices as the utility chips, with the loadout's own always among them. */
  loadout: readonly ChipOption[];
  zones: readonly ChipOption[];
}
