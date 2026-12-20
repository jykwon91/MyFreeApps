/** Words the web and phone Professions screens say identically. */
export const GET_STARTED_TITLE = "Get started: train it first";

export const SECONDARY_INTRO = "Nothing shows up in your spellbook, and a fishing pole won't equip, until you've trained the profession.";

/** The note over a crafting route: what "Make about" counts. The web follows it with where to buy materials. */
export const MAKE_ABOUT_NOTE = "\"Make about\" counts the extra crafts while a recipe is yellow or green, when a point isn't certain.";

/** The line over a crafting route: the profession's intro and how many crafts the route takes in all. */
export function routeIntroText(intro: string, crafts: number): string {
  return `${intro} About ${crafts} crafts in all.`;
}
