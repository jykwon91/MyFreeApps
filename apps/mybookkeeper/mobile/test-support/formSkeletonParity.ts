import { fontSize, lightColors, SKELETON_DATE_BUTTONS, SKELETON_UNLABELLED_CONTROLS } from "@platform/mobile";
import type { FormSkeletonField } from "@platform/mobile";
import { StyleSheet } from "react-native";
import type { TextStyle } from "react-native";

interface RenderedNode {
  type?: string;
  props?: {
    accessible?: boolean;
    accessibilityElementsHidden?: boolean;
    importantForAccessibility?: string;
    accessibilityRole?: string;
    accessibilityState?: { busy?: boolean };
    style?: TextStyle | TextStyle[];
  };
  children?: unknown;
}

/** What a rendered form draws that a skeleton stands in for, in the order it draws it. */
export interface FormShape {
  labels: string[];
  textBoxes: number;
  switches: number;
  /** The words on its buttons. */
  buttons: string[];
  /** The label of each read-only fact. */
  facts: string[];
  /** Muted body lines: paragraphs between fields and notes under a list of options or beside a switch. */
  notes: string[];
}

/** Buttons a skeleton draws inside another control (a date's, a text box's trailing Copy), not as a button of their own. */
const BUTTONS_OF_OTHER_CONTROLS = [...SKELETON_DATE_BUTTONS, "Choose", "Copy"];

function nodesOf(tree: unknown): RenderedNode[] {
  if (Array.isArray(tree)) return tree.flatMap(nodesOf);
  if (tree === null || typeof tree !== "object") return [];
  const node = tree as RenderedNode;
  return [node, ...nodesOf(node.children)];
}

/** Every node except the ones under a node `skip` matches: a button's or a fact's own words are not body notes. */
function nodesOutside(tree: unknown, skip: (node: RenderedNode) => boolean): RenderedNode[] {
  if (Array.isArray(tree)) return tree.flatMap((child) => nodesOutside(child, skip));
  if (tree === null || typeof tree !== "object") return [];
  const node = tree as RenderedNode;
  return skip(node) ? [node] : [node, ...nodesOutside(node.children, skip)];
}

function childNodes(node: RenderedNode): RenderedNode[] {
  return Array.isArray(node.children) ? (node.children as RenderedNode[]).filter((child) => typeof child === "object" && child !== null) : [];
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

/** A save, upload or remove button: a `LoadingButton` is the one pressable that reports `busy`. */
function isButton(node: RenderedNode): boolean {
  return node.props?.accessibilityRole === "button" && node.props.accessibilityState?.busy !== undefined;
}

/** A read-only fact is an accessible view of two lines of text and no role of its own. */
function isFact(node: RenderedNode): boolean {
  const texts = childNodes(node).filter((child) => child.type === "Text");
  return node.type === "View" && node.props?.accessible === true && node.props.accessibilityRole === undefined && texts.length === 2;
}

function isNote(node: RenderedNode): boolean {
  if (node.type !== "Text" || node.props?.accessibilityElementsHidden === true) return false;
  const style = StyleSheet.flatten(node.props?.style);
  return style?.fontSize === fontSize.sm && style.color === lightColors.mutedForeground;
}

export function renderedFormShape(tree: unknown): FormShape {
  const nodes = nodesOf(tree);
  return {
    labels: nodes.filter(isLabel).map((node) => textOf(node.children)),
    textBoxes: nodes.filter((node) => node.type === "TextInput").length,
    // The row (a `View`) is the switch for a screen reader; the native switch inside it repeats the role.
    switches: nodes.filter((node) => node.type === "View" && node.props?.accessibilityRole === "switch").length,
    buttons: nodes.filter(isButton).map((node) => textOf(node.children)).filter((text) => !BUTTONS_OF_OTHER_CONTROLS.includes(text)),
    facts: nodes.filter(isFact).map((node) => textOf(childNodes(node)[0].children)),
    notes: nodesOutside(tree, (node) => isButton(node) || isFact(node)).filter(isNote).map((node) => textOf(node.children)),
  };
}

function isLabelledControl(control: FormSkeletonField): boolean {
  return typeof control !== "string" || !SKELETON_UNLABELLED_CONTROLS.includes(control);
}

function emptyShape(): FormShape {
  return { labels: [], textBoxes: 0, switches: 0, buttons: [], facts: [], notes: [] };
}

function merge(into: FormShape, from: FormShape): void {
  into.labels.push(...from.labels);
  into.textBoxes += from.textBoxes;
  into.switches += from.switches;
  into.buttons.push(...from.buttons);
  into.facts.push(...from.facts);
  into.notes.push(...from.notes);
}

/** The same shape, read from a skeleton's field list. */
export function listedFormShape(fields: readonly FormSkeletonField[]): FormShape {
  const shape = emptyShape();
  for (const field of fields) {
    if (typeof field === "string") {
      if (field === "input") shape.textBoxes += 1;
      if (field === "switch") shape.switches += 1;
    } else if ("row" in field) {
      merge(shape, listedFormShape(field.row.map((item) => item.field)));
    } else if ("section" in field) {
      merge(shape, listedFormShape(field.section.fields));
    } else if ("paragraph" in field) {
      if ((field.size ?? "sm") === "sm" && field.weight === undefined) shape.notes.push(field.paragraph);
    } else if ("control" in field) {
      const { control, label, required, hint, hintSize } = field;
      if (label !== undefined && isLabelledControl(control)) shape.labels.push(`${label}${required ? " *" : ""}`);
      if (control === "input" || (typeof control === "object" && "multiline" in control)) shape.textBoxes += 1;
      if (control === "switch") shape.switches += 1;
      if (control === "button" && label !== undefined) shape.buttons.push(label);
      if (control === "fact" && label !== undefined) shape.facts.push(label);
      if (hint !== undefined && (hintSize === "sm" || control === "switch")) shape.notes.push(hint);
    } else if ("multiline" in field) {
      shape.textBoxes += 1;
    }
  }
  return shape;
}
