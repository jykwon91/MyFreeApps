import type { ChipAction } from "../types/entry/chip-action";

export const CHIP_ACTION = {
  CONFIRM: "confirm",
  RETRY: "retry",
} as const satisfies Record<string, ChipAction["kind"]>;
