import { SKILL_PARAM } from "./savedSkill";

/** `href` with your skill as `?skill=` before any `#hash`, so the page it opens starts at your skill. No skill = unchanged. */
export function hrefWithSkill(href: string, skill: number | null): string {
  if (skill === null) return href;
  const [path, hash] = href.split("#");
  return `${path}?${SKILL_PARAM}=${skill}${hash ? `#${hash}` : ""}`;
}
