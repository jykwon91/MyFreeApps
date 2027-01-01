import type { EndpointField } from "./EndpointField";

/** The words being typed in one of the directions' boxes (null: none is being edited), and what the boxes do with them. */
export interface EndpointDraftState {
  /** The box being edited, with what's typed in it. */
  draft: { field: EndpointField; text: string } | null;
  /** What's typed differs from the box's own text, so it is searched. */
  isEdited: boolean;
  /** What a box shows: what's typed in it while it is being edited, else its end's name. */
  textOf: (field: EndpointField) => string;
  focus: (field: EndpointField) => void;
  type: (field: EndpointField, text: string) => void;
  /** Leaving a box nothing was typed in puts its end's name back. */
  blur: (field: EndpointField) => void;
  /** Lets go of what's typed: the boxes show their ends again. */
  clear: () => void;
}
