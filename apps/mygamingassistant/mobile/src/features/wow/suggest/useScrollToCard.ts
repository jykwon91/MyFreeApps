import { useContext, useEffect, useState, type ComponentRef } from "react";
import type { View } from "react-native";
import { ScrollBackContext } from "../shared/ScrollBackContext";

/**
 * Brings the card the page points at (a "View on board", a shared link) to the top of the screen once it is drawn. Hand the
 * returned function to that card as its ref.
 */
export function useScrollToCard(targetId: string | null): (card: ComponentRef<typeof View> | null) => void {
  const scrollBack = useContext(ScrollBackContext);
  const [card, setCard] = useState<ComponentRef<typeof View> | null>(null);
  useEffect(() => {
    if (targetId !== null && card !== null) scrollBack(card);
  }, [targetId, card, scrollBack]);
  return setCard;
}
