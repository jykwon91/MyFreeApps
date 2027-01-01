/** A screen reader's action on the map: what it's called, what it says, and what it does. */
export interface MapCanvasAction {
  name: string;
  label: string;
  run: () => void;
}
