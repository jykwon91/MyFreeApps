/** The bars screens have pinned at the bottom (useToastBottomInset), each by its own key; the last one set lifts the toast. */
export interface ToastInsets {
  set: (key: symbol, points: number) => void;
  remove: (key: symbol) => void;
}
