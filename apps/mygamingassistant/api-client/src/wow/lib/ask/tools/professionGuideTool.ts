/** `profession_guide` — the Professions page's own route for the profession, from the player's skill. */
import { ASK_CARD } from "../../../data/ask/askCardKinds";
import { ASK_LIMITS } from "../../../data/ask/askLimits";
import { ASK_TOOL_NOTE } from "../../../data/ask/askToolNotes";
import { PROFESSION_GROUPS } from "../../../data/professions/professionPicker";
import { professionPageHref } from "../askGuideLinks";
import { professionRouteRows } from "../professionRouteRows";
import type { AskProfessionInput } from "../../../types/ask/askProfessionInput";
import type { AskToolData } from "../../../types/ask/askToolData";
import type { AskToolOutcome } from "../../../types/ask/askToolOutcome";

export async function professionGuideTool(input: AskProfessionInput, data: AskToolData): Promise<AskToolOutcome> {
  const [route, icons] = await Promise.all([data.loadProfessionRoute(input.profession), data.loadIcons()]);
  const label = PROFESSION_GROUPS.flatMap((g) => g.options).find((o) => o.id === input.profession)?.label ?? input.profession;
  const { rows, more, done } = professionRouteRows(route, input.skill, {
    label,
    faction: data.player.faction,
    max: ASK_LIMITS.cardRows,
    icons,
  });
  const priced = route.kind === "crafting" && route.priced;

  const result = {
    profession: label,
    from_skill: input.skill ?? ASK_TOOL_NOTE.start,
    ...(done ? { note: ASK_TOOL_NOTE.pastRoute } : {}),
    steps: rows.map((r) => ({
      skill: r.skill,
      do: r.name,
      details: r.lines,
      unconfirmed_in_forever: r.provenance !== null,
    })),
    more_steps: more,
    ...(priced ? { page_works_out_cheapest_route: true } : {}),
  };
  const card: AskToolOutcome["card"] = {
    kind: ASK_CARD.profession,
    profession: input.profession,
    label,
    skill: input.skill,
    rows,
    more,
    priced,
    pageHref: professionPageHref(input.profession, input.skill),
  };
  return { content: JSON.stringify(result), isError: false, card };
}
