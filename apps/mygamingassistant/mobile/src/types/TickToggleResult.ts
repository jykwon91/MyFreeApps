/** What a tick did: whether the item had been ticked, and how to put it back. */
export interface TickToggleResult {
  wasTicked: boolean;
  undo: () => void;
}
