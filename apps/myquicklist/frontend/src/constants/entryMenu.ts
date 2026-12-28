/** Shared look of a chip-shaped menu trigger and of a 44px menu row. */
export const CHIP_BUTTON_CLASS =
  "inline-flex min-h-[44px] items-center gap-1 rounded-full px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring";

export const MENU_CONTENT_CLASS =
  "z-50 max-h-[min(24rem,var(--radix-dropdown-menu-content-available-height))] min-w-[14rem] overflow-y-auto rounded-lg border bg-card p-1 shadow-lg";

export const MENU_ROW_CLASS = "flex min-h-[44px] cursor-pointer items-center gap-2 rounded-md px-3 text-sm";

/** The tag picker's value for "no tag" (Radix radio items need a string). */
export const NO_TAG_VALUE = "none";
