import type { RenderedNode } from "@platform/mobile/test-support/types/RenderedNode";

/** Every value the host nodes of a `screen.toJSON()` tree give a prop, outermost first, such as a native header's "title". */
export function propValues(node: RenderedNode | string | readonly (RenderedNode | string)[] | null, prop: string): unknown[] {
  if (node === null || typeof node === "string") return [];
  if (Array.isArray(node)) return node.flatMap((each) => propValues(each, prop));
  const rendered = node as RenderedNode;
  const below = (rendered.children ?? []).flatMap((child) => propValues(child, prop));
  return prop in rendered.props ? [rendered.props[prop], ...below] : below;
}

/** How many host nodes of a native type (such as "RCTRefreshControl") a `screen.toJSON()` tree holds. */
export function countHostType(node: RenderedNode | string | readonly (RenderedNode | string)[] | null, type: string): number {
  if (node === null || typeof node === "string") return 0;
  if (Array.isArray(node)) return node.reduce<number>((total, each) => total + countHostType(each, type), 0);
  const rendered = node as RenderedNode;
  return (rendered.type === type ? 1 : 0) + (rendered.children ?? []).reduce<number>((total, child) => total + countHostType(child, type), 0);
}
