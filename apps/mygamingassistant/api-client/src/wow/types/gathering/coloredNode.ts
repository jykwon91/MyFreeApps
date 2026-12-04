import type { ResolvedNode } from "./resolvedNode";
import type { SkillColor } from "./skillColor";

/** A node and its colour at your skill. */
export interface ColoredNode {
  resolved: ResolvedNode;
  color: SkillColor;
}
