/** Shared classes of the guild page's controls. */
export const GUILD_CONTROL =
  "w-full min-h-[44px] rounded-md border bg-background px-3 py-2 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
/** A roster profession chip (44px tall; doesn't shrink in the phone's sideways row). */
export const GUILD_PROFESSION_CHIP =
  "inline-flex min-h-[44px] shrink-0 snap-start items-center gap-1.5 rounded-full border bg-card px-3 text-sm font-medium hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
/** The picked chip: a ring and tint, and aria-pressed says it too. */
export const GUILD_PROFESSION_CHIP_ON = "border-primary bg-primary/10 ring-1 ring-primary";
/** A number cell of the member table. */
export const GUILD_NUMBER_CELL = "px-3 py-1 text-right tabular-nums";
/** A leaderboard row (full width under the podium's three columns). */
export const LEADERBOARD_ROW =
  "flex min-h-[44px] items-center gap-3 rounded-lg border bg-card px-3 py-1.5 sm:col-span-3";
/** The viewer's own row or card: a ring and tint, never colour alone (it also says "You"). */
export const LEADERBOARD_MINE = "ring-2 ring-primary bg-primary/10";
/** A podium card: a row on a phone (its bar wraps to a line of its own); 1st is taller, with a gold border and glow. */
export const PODIUM_CARD = "flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3 sm:flex-col sm:justify-end sm:gap-2 sm:p-4 sm:text-center";
export const PODIUM_CARD_FIRST =
  "border-2 bg-gradient-to-b from-[#F2C94C]/25 to-card shadow-[0_0_24px_4px_rgba(242,201,76,0.35)] sm:min-h-[208px]";
/** A podium card's top border wears the member's class colour (``memberClassStyle`` sets the variables). */
export const PODIUM_CLASS_TOP = "relative border-t-4 border-t-[color:var(--c-light,transparent)] dark:border-t-[color:var(--c-dark,transparent)]";
/** The "Champion" ribbon on a 1st-place card. */
export const PODIUM_RIBBON =
  "absolute left-3 top-0 -translate-y-1/2 rounded-full bg-[#F2C94C] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-900 shadow sm:left-1/2 sm:-translate-x-1/2";
export const PODIUM_CARD_OTHER = "sm:min-h-[172px]";
/** The champion's render on their card: a small portrait beside the name on a phone, a tall one above it on wide screens. */
export const PODIUM_RENDER = "h-20 w-14 shrink-0 object-contain object-bottom drop-shadow-lg sm:h-40 sm:w-full";
/** The same space when Blizzard has no picture: a muted silhouette. */
export const PODIUM_RENDER_MISSING = "flex h-20 w-14 shrink-0 items-end justify-center text-muted-foreground sm:h-40 sm:w-full";
/** 2nd and 3rd place's render: a size down from the champion's, so 1st still stands tallest. */
export const PODIUM_RENDER_RUNNER_UP = "h-16 w-12 shrink-0 object-contain object-bottom drop-shadow sm:h-28 sm:w-full";
/** Their silhouette when Blizzard has no picture. */
export const PODIUM_RENDER_RUNNER_UP_MISSING = "flex h-16 w-12 shrink-0 items-end justify-center text-muted-foreground sm:h-28 sm:w-full";
/** The silhouette icon inside each missing-picture box. */
export const PODIUM_RENDER_ICON = "h-8 w-8 sm:h-14 sm:w-14";
export const PODIUM_RENDER_RUNNER_UP_ICON = "h-7 w-7 sm:h-10 sm:w-10";
/** The holder's render on a Firsts card: a fixed portrait beside the holder's name, at every width. */
export const FIRST_RENDER = "h-24 w-16 shrink-0 object-contain object-bottom drop-shadow-lg sm:h-32 sm:w-20";
export const FIRST_RENDER_MISSING = "flex h-24 w-16 shrink-0 items-end justify-center text-muted-foreground sm:h-32 sm:w-20";
export const FIRST_RENDER_ICON = "h-10 w-10 sm:h-14 sm:w-14";
/** The classes a render takes, by whether it's the champion's (bigger) or a runner-up's. */
export const PODIUM_RENDER_CLASSES = {
  champion: { image: PODIUM_RENDER, missing: PODIUM_RENDER_MISSING, icon: PODIUM_RENDER_ICON },
  runnerUp: { image: PODIUM_RENDER_RUNNER_UP, missing: PODIUM_RENDER_RUNNER_UP_MISSING, icon: PODIUM_RENDER_RUNNER_UP_ICON },
  first: { image: FIRST_RENDER, missing: FIRST_RENDER_MISSING, icon: FIRST_RENDER_ICON },
} as const;
/** Where each podium card stands on wide screens: the first in the middle, the second left, the third right. */
export const PODIUM_SLOTS = ["sm:col-start-2", "sm:col-start-1", "sm:col-start-3"] as const;
/**
 * One category's leaderboard tiles: a sideways row on a phone, the next tile peeking so it reads as scrollable;
 * a grid from `sm`. ``BOARD_TILE`` is one tile, ``BOARD_TILE_ON`` the board being shown.
 */
export const BOARD_TILE_ROW =
  "-mx-3 flex snap-x scroll-px-3 gap-2 overflow-x-auto px-3 py-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-4";
export const BOARD_TILE =
  "flex min-h-[72px] w-[72%] shrink-0 snap-start flex-col justify-between gap-1 rounded-xl border-2 bg-card p-3 text-left text-card-foreground shadow-sm transition hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transform-none sm:w-auto";
export const BOARD_TILE_ON = "border-[#F2C94C] bg-[#F2C94C]/15 hover:border-[#F2C94C]";
/** A member's name in their class colour (``memberClassStyle`` sets the variables); plain text for an unknown class. */
export const CLASS_NAME_TEXT = "text-[var(--c-light,currentColor)] dark:text-[var(--c-dark,currentColor)]";

/**
 * A guild title medallion: a shield-ish shape (flat shoulders, rounded point) on a tier gradient with a 2px tier
 * border and glow (``GUILD_TITLE_TIER_STYLES``). Epic and legendary ones get a slow shine sweep that holds still
 * for anyone who prefers reduced motion (``guild-shine`` is in index.css).
 */
export const TITLE_MEDALLION =
  "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-t-lg rounded-b-[45%] border-2 bg-gradient-to-br text-white";
export const TITLE_MEDALLION_SIZE = { hero: "h-16 w-14", card: "h-11 w-10", inline: "h-8 w-7" } as const;
export const TITLE_ICON_SIZE = { hero: "h-9 w-9", card: "h-6 w-6", inline: "h-4 w-4" } as const;
export const TITLE_SHINE =
  "pointer-events-none absolute inset-y-0 -left-full w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/50 to-transparent animate-[guild-shine_3.5s_ease-in-out_infinite] motion-reduce:animate-none";
/** The title by a member's name: a pill tinted in the tier colour. */
export const TITLE_PILL = "inline-flex max-w-full items-center gap-1.5 rounded-lg border py-0.5 pl-1 pr-2";
/** The small "This week" pip on a weekly title. */
export const TITLE_PIP = "rounded-full border border-current px-1.5 text-[10px] font-semibold uppercase leading-4 tracking-wide";

/** A section of the fun part of the guild page. */
export const HALL_SECTION = "space-y-3 rounded-xl border bg-card p-3 sm:p-4";
export const HALL_HEADING = "flex items-center gap-2 text-lg font-bold";
/**
 * The Firsts showcase on the Firsts tab: a legendary-orange frame and glow so it outshines the other sections, with
 * one big card per first (bg-card; popover/accent tokens are no-ops here). The grid is one column on a phone, two from `lg`:
a card stacks its parts so the text gets the full width, never squeezed between an icon and a render.
 */
export const FIRSTS_SECTION =
  "space-y-3 rounded-xl border-2 border-[#ff8000]/70 bg-gradient-to-b from-[#ff8000]/15 to-card p-3 shadow-[0_0_24px_4px_rgba(255,128,0,0.2)] sm:p-4";
export const FIRSTS_HEADING = "flex items-center gap-2 text-xl font-extrabold sm:text-2xl";
export const FIRSTS_GRID = "grid grid-cols-1 gap-4 lg:grid-cols-2";
export const FIRST_CARD = "relative flex flex-col gap-3 overflow-hidden rounded-xl border-2 border-[#ff8000]/70 bg-card p-5";
/** A first reached within the last week: a gold ring on top of the card's own frame. */
export const FIRST_CARD_NEW = "ring-2 ring-[#F2C94C] ring-offset-2 ring-offset-card";
/** A Firsts card's header (medallion beside title and label) and its holder row (name, render beside it). */
export const FIRST_CARD_HEADER = "flex items-center gap-3";
export const FIRST_CARD_HOLDER = "flex items-center justify-between gap-4";
export const FIRST_NEW_BADGE =
  "inline-flex items-center rounded-full bg-[#F2C94C] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-900";
/** A goal nobody has reached yet: a dashed, muted chip. */
export const FIRST_UNCLAIMED_CHIP = "inline-flex items-center rounded-full border border-dashed px-2.5 py-1 text-xs text-muted-foreground";
/** A title card in the Hall of Titles; the tier's tint goes with it. */
export const TITLE_CARD = "flex flex-col gap-1.5 rounded-xl border-2 p-3";
/** The weekly heroes' row: a snapping strip scrolling inside itself on a phone, a grid from `sm`. */
export const HERO_STRIP =
  "-mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3";
export const HERO_CARD =
  "relative flex w-[78%] min-w-[240px] shrink-0 snap-start flex-col gap-1 rounded-xl border-2 border-[#ff8000]/50 bg-gradient-to-b from-[#ff8000]/10 to-card p-3 sm:w-auto sm:min-w-0";
/** The banner's text on its dark field, in a member's in-game class colour (the light-theme darkening would be too dim here). */
export const CLASS_NAME_TEXT_ON_DARK = "text-[var(--c-dark,currentColor)]";
/** The Home tab's shout-out card, pink so it reads as a celebration rather than a stat. */
export const SHOUTOUT_CARD =
  "flex flex-col gap-2 rounded-xl border-2 border-pink-400/50 bg-gradient-to-b from-pink-400/15 to-card p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4";
/** Its badge: a pink pill with a heart. */
export const SHOUTOUT_BADGE =
  "inline-flex w-fit items-center gap-1.5 rounded-full border border-pink-500/40 bg-pink-500/15 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-pink-700 dark:text-pink-300";
