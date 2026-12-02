import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

/** Whether this screen is the one showing: false while another screen is pushed over it or the app leaves it. */
export function useIsScreenFocused(): boolean {
  const [isFocused, setIsFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, []),
  );
  return isFocused;
}
