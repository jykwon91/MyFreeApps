import { createContext, useContext } from "react";

interface HelpOpenState {
  isOpen: (key: string) => boolean;
  toggle: (key: string) => void;
}

/** Which folds of the Help cards are open, held by the list: a windowed list drops the cards that scroll away, and a fold held in its card would shut. */
export const HelpOpenContext = createContext<HelpOpenState>({ isOpen: () => false, toggle: () => undefined });

/** Whether the fold with this key is open, and a way to flip it. */
export function useHelpFold(key: string): [boolean, () => void] {
  const { isOpen, toggle } = useContext(HelpOpenContext);
  return [isOpen(key), () => toggle(key)];
}
