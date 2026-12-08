/**
 * An Undo that does nothing once its screen is gone. Reset's Undo writes the old build back through the current
 * route, so run late (after the player moved to another page or class) it would write that query onto the wrong
 * page. `isActive` is the screen's own test: still mounted on the website, still focused on the phone.
 */
export function guardedUndo(isActive: () => boolean, undo: () => void): () => void {
  return () => {
    if (isActive()) undo();
  };
}
