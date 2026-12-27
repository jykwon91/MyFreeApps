/** Operator wording for a field name inside an `unresolved_slug` code. */
const SLUG_FIELD_LABELS: Readonly<Record<string, string>> = {
  game: "game",
  map: "map",
  target_zone: "target zone",
  stand_zone: "stand zone",
  utility_type: "utility",
};

/** `key=value` parts of a code's tail, e.g. `claude=cs2:forced=valorant`. */
function pairs(parts: readonly string[]): Record<string, string> {
  return Object.fromEntries(
    parts.map((part) => {
      const at = part.indexOf("=");
      return at < 0 ? [part, ""] : [part.slice(0, at), part.slice(at + 1)];
    }),
  );
}

/**
 * A reviewer-readable sentence for one classifier code, or the raw code when it
 * is not one we know (a new code still shows, just unphrased).
 */
export function describeClassifierCode(code: string): string {
  const [kind, ...rest] = code.split(":");

  if (kind === "unresolved_slug" && rest.length >= 2) {
    const [field, slug] = rest;
    const label = SLUG_FIELD_LABELS[field] ?? field;
    return `The classifier answered ${label} "${slug}", which is not in the library, so that field is blank.`;
  }
  if (kind === "game_hint_override" || kind === "map_hint_override") {
    const { claude, forced } = pairs(rest);
    const what = kind === "game_hint_override" ? "game" : "map";
    return `The source pins the ${what} to "${forced}"; the classifier said "${claude}".`;
  }
  if (kind === "agent_hint_override") {
    const { claude, agent, scoped } = pairs(rest);
    return `The source is scoped to agent "${scoped}"; the classifier said "${claude}" (agent "${agent}"), so the utility is blank.`;
  }
  if (kind === "cross_game_rejected") {
    const { map, classified, actual } = pairs(rest);
    return `The classifier said game "${classified}" but map "${map}" belongs to "${actual}", so the map and zones are blank.`;
  }
  if (kind === "invalid_side") {
    return `The classifier answered an unknown side "${rest.join(":")}", so the side is blank.`;
  }
  if (kind === "invalid_confidence") {
    return `The classifier gave a confidence that is not a number ("${rest.join(":")}").`;
  }
  return code;
}
