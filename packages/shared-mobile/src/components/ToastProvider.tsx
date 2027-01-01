import { useCallback, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import { useTheme } from "../theme/useTheme";
import type { ShownToast } from "../types/ShownToast";
import type { ToastInset } from "../types/ToastInset";
import { withInset } from "../utils/withInset";
import type { ToastAction } from "../types/ToastAction";
import type { ToastProviderProps } from "../types/ToastProviderProps";
import type { ToastVariant } from "../types/ToastVariant";
import Toast from "./Toast";
import { ToastContext } from "./ToastContext";
import { ToastInsetContext } from "./ToastInsetContext";

/**
 * Holds the toast above the screens, so a message outlives the screen that sent it. A toast replaced by
 * another, or hidden with dismissToast, tells its action's `onDismiss`; the toast itself does when it
 * times out or is closed.
 */
export default function ToastProvider({ children, bottomOffset }: ToastProviderProps) {
  const { spacing } = useTheme();
  // From the bottom of the screen, nav bar included: Android draws edge to edge, so the toast is measured from there.
  const keyboardHeight = useKeyboardState((keyboard) => (keyboard.isVisible ? keyboard.height : 0));
  const [toast, setToast] = useState<ShownToast | null>(null);
  const [insets, setInsets] = useState<readonly ToastInset[]>([]);
  const shown = useRef<ShownToast | null>(null);
  const lastId = useRef(0);

  const replaceWith = useCallback((next: ShownToast | null): void => {
    const previous = shown.current;
    shown.current = next;
    setToast(next);
    previous?.action?.onDismiss?.();
  }, []);

  const value = useMemo(() => {
    function show(message: string, variant: ToastVariant, action?: ToastAction, isVisualOnly?: boolean): void {
      lastId.current += 1;
      replaceWith({ id: lastId.current, message, variant, action, isVisualOnly });
    }
    return {
      showToast: (message: string, variant: ToastVariant = "success", action?: ToastAction) => show(message, variant, action),
      dismissToast: (message: string) => {
        if (shown.current?.message === message) replaceWith(null);
      },
      showVisualToast: (message: string, variant: ToastVariant = "success") => show(message, variant, undefined, true),
    };
  }, [replaceWith]);

  const insetsValue = useMemo(
    () => ({
      // A key already set keeps its place, so a screen whose bar changes height doesn't jump ahead of a later one.
      set: (key: symbol, points: number) => setInsets((current) => withInset(current, { key, points })),
      remove: (key: symbol) => setInsets((current) => current.filter((inset) => inset.key !== key)),
    }),
    [],
  );
  const inset = insets.length === 0 ? 0 : insets[insets.length - 1].points;

  // The toast told its own action it went; only forget it, if it's still the one showing.
  const closed = useCallback((id: number): void => {
    if (shown.current?.id !== id) return;
    shown.current = null;
    setToast(null);
  }, []);

  // The keyboard covers the tab bar, so above it is clear; a screen's pinned bar adds its inset either way.
  const bottom = (keyboardHeight ? keyboardHeight + spacing.md : bottomOffset) + inset;

  return (
    <ToastInsetContext.Provider value={insetsValue}>
      <ToastContext.Provider value={value}>
        <View style={{ flex: 1 }}>
          {children}
          {toast ? (
            <Toast
              // A new toast is a new element, so saying the same thing twice restarts its timer.
              key={toast.id}
              message={toast.message}
              action={toast.action}
              isVisualOnly={toast.isVisualOnly}
              onDismiss={() => closed(toast.id)}
              style={{ position: "absolute", left: spacing.lg, right: spacing.lg, bottom }}
              variant={toast.variant}
            />
          ) : null}
        </View>
      </ToastContext.Provider>
    </ToastInsetContext.Provider>
  );
}
