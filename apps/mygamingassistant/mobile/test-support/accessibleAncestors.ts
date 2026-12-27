interface AncestorNode {
  props: Record<string, unknown>;
  parent: AncestorNode | null;
}

/** How many of a node's ancestors are one spoken group (`accessible`): a screen reader reads such a group as one thing, so a link inside it can't be reached. */
export function accessibleAncestors(node: AncestorNode): number {
  let count = 0;
  for (let parent = node.parent; parent; parent = parent.parent) if (parent.props.accessible === true) count += 1;
  return count;
}
