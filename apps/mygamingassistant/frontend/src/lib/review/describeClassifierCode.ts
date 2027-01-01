/** Operator wording for a field name inside an `unresolved_slug` code. */
const SLUG_FIELD_LABELS: Readonly<Record<string, string>> = {
  game: "game",
  map: "map",
  target_zone: "target zone",
  stand_zone: "stand zone",
  utility_type: "utility",
};

const UNKNOWN_GAME = "?";

/** `key=value` parts of a code's tail, e.g. `claude=cs2:forced=valorant`. */
function pairs(parts: readonly string[]): Record<string, string> {
  return Object.fromEntries(
    parts.flatMap((part) => {
      const at = part.indexOf("=");
      return at < 0 ? [] : [[part.slice(0, at), part.slice(at + 1)]];
    }),
  );
}

/** The values of `keys` in `parts`, or null when any is missing. */
function requirePairs(parts: readonly string[], keys: readonly string[]): string[] | null {
  const found = pairs(parts);
  return keys.every((key) => found[key] !== undefined) ? keys.map((key) => found[key]) : null;
}

/** `unresolved_slug:<field>:<slug>:game=<game or ?>`; the slug may itself contain ':'. */
function describeUnresolvedSlug(rest: readonly string[]): string | null {
  const last = rest[rest.length - 1];
  if (rest.length < 3 || !last.startsWith("game=")) return null;
  const [field, ...slugParts] = rest.slice(0, -1);
  const slug = slugParts.join(":");
  const label = SLUG_FIELD_LABELS[field] ?? field;
  const gameKnown = last.slice("game=".length) !== UNKNOWN_GAME;
  if (field === "game" || gameKnown) {
    return `The classifier answered ${label} "${slug}", which is not in the library, so that field is blank.`;
  }
  return `The classifier answered ${label} "${slug}", but no game was identified, so that field is blank.`;
}

/**
 * A reviewer-readable sentence for one classifier code, or the raw code when it
 * is not one we know or is missing a part (a new or odd code still shows,
 * just unphrased).
 */
export function describeClassifierCode(code: string): string {
  const [kind, ...rest] = code.split(":");
  let described: string | null = null;

  if (kind === "unresolved_slug") {
    described = describeUnresolvedSlug(rest);
  } else if (kind === "game_hint_override" || kind === "map_hint_override") {
    const values = requirePairs(rest, ["claude", "forced"]);
    const what = kind === "game_hint_override" ? "game" : "map";
    if (values) described = `The source pins the ${what} to "${values[1]}"; the classifier said "${values[0]}".`;
  } else if (kind === "agent_hint_override") {
    const values = requirePairs(rest, ["claude", "agent", "scoped"]);
    if (values) {
      described = `The source is scoped to agent "${values[2]}"; the classifier said "${values[0]}" (agent "${values[1]}"), so the utility is blank.`;
    }
  } else if (kind === "cross_game_rejected") {
    const values = requirePairs(rest, ["map", "classified", "actual"]);
    if (values) {
      described = `The classifier said game "${values[1]}" but map "${values[0]}" belongs to "${values[2]}", so the map and zones are blank.`;
    }
  } else if (kind === "invalid_side" && rest.length > 0) {
    described = `The classifier answered an unknown side "${rest.join(":")}", so the side is blank.`;
  } else if (kind === "invalid_confidence" && rest.length > 0) {
    described = `The classifier gave a confidence that is not a number ("${rest.join(":")}").`;
  }
  return described ?? code;
}
