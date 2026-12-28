import type { FormSkeletonField } from "@platform/mobile";

interface RenderedNode {
  type?: string;
  props?: { accessibilityElementsHidden?: boolean; importantForAccessibility?: string; accessibilityRole?: string };
  children?: unknown;
}

/** What a rendered form draws that a skeleton stands in for: its labels in order, its text boxes and its switches. */
export interface FormShape {
  labels: string[];
  textBoxes: number;
  switches: number;
}

function nodesOf(tree: unknown): RenderedNode[] {
  if (Array.isArray(tree)) return tree.flatMap(nodesOf);
  if (tree === null || typeof tree !== "object") return [];
  const node = tree as RenderedNode;
  return [node, ...nodesOf(node.children)];
}

function textOf(tree: unknown): string {
  if (typeof tree === "string") return tree;
  if (Array.isArray(tree)) return tree.map(textOf).join("");
  if (tree === null || typeof tree !== "object") return "";
  return textOf((tree as RenderedNode).children);
}

/** A field label is the one `Text` a form hides from screen readers (the control carries the name). */
function isLabel(node: RenderedNode): boolean {
  return node.type === "Text" && node.props?.accessibilityElementsHidden === true && node.props.importantForAccessibility === "no";
}

export function renderedFormShape(tree: unknown): FormShape {
  const nodes = nodesOf(tree);
  return {
    labels: nodes.filter(isLabel).map((node) => textOf(node.children)),
    textBoxes: nodes.filter((node) => node.type === "TextInput").length,
    // The row (a `View`) is the switch for a screen reader; the native switch inside it repeats the role.
    switches: nodes.filter((node) => node.type === "View" && node.props?.accessibilityRole === "switch").length,
  };
}

const CONTROLS_WITHOUT_LABEL_LINE = ["switch", "fact", "button"];

function isLabelledControl(field: Extract<FormSkeletonField, { control: unknown }>): boolean {
  return typeof field.control !== "string" || !CONTROLS_WITHOUT_LABEL_LINE.includes(field.control);
}

/** The same shape, read from a skeleton's field list. */
export function listedFormShape(fields: readonly FormSkeletonField[]): FormShape {
  const shape: FormShape = { labels: [], textBoxes: 0, switches: 0 };
  for (const field of fields) {
    if (typeof field === "string") {
      if (field === "input") shape.textBoxes += 1;
      if (field === "switch") shape.switches += 1;
    } else if ("row" in field) {
      const inner = listedFormShape(field.row.map((item) => item.field));
      shape.labels.push(...inner.labels);
      shape.textBoxes += inner.textBoxes;
      shape.switches += inner.switches;
    } else if ("section" in field) {
      const inner = listedFormShape(field.section.fields);
      shape.labels.push(...inner.labels);
      shape.textBoxes += inner.textBoxes;
      shape.switches += inner.switches;
    } else if ("control" in field) {
      const { control, label, required } = field;
      if (label !== undefined && isLabelledControl(field)) shape.labels.push(`${label}${required ? " *" : ""}`);
      if (control === "input" || (typeof control === "object" && "multiline" in control)) shape.textBoxes += 1;
      if (control === "switch") shape.switches += 1;
    } else if ("multiline" in field) {
      shape.textBoxes += 1;
    }
  }
  return shape;
}
