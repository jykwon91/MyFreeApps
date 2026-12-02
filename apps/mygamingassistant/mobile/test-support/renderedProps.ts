import type { RenderedNode } from "@platform/mobile/test-support/types/RenderedNode";

/** Every value the host nodes of a `screen.toJSON()` tree give a prop, outermost first, such as a native header's "title". */
export function propValues(node: RenderedNode | string | readonly (RenderedNode | string)[] | null, prop: string): unknown[] {
  if (node === null || typeof node === "string") return [];
  if (Array.isArray(node)) return node.flatMap((each) => propValues(each, prop));
  const rendered = node as RenderedNode;
  const below = (rendered.children ?? []).flatMap((child) => propValues(child, prop));
  return prop in rendered.props ? [rendered.props[prop], ...below] : below;
}
