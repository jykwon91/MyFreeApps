import Spinner from "../icons/Spinner";
import { cn } from "../../utils/cn";

export interface SwitchProps
  extends Omit<React.ComponentProps<"button">, "onChange" | "onClick" | "role" | "aria-checked" | "aria-disabled" | "type"> {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  /** A save is in flight: the switch stays where it was, shows a spinner and can't be pressed again. */
  isLoading?: boolean;
}

/**
 * An on/off switch for a setting. Give it a name with ``aria-labelledby`` (or ``aria-label``) and, for
 * the hint, ``aria-describedby``. The visible track is 24px tall inside a 44px touch target.
 */
export default function Switch({ checked, onCheckedChange, isLoading = false, disabled, className, ...props }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-busy={isLoading || undefined}
      // aria-disabled, not disabled, while saving: a disabled button drops the keyboard focus.
      aria-disabled={disabled || isLoading || undefined}
      onClick={() => {
        if (!disabled && !isLoading) onCheckedChange(!checked);
      }}
      className={cn(
        "inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-disabled:cursor-not-allowed aria-disabled:opacity-60",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors motion-reduce:transition-none",
          checked ? "bg-primary" : "bg-muted-foreground/60",
        )}
      >
        <span
          className={cn(
            "flex h-5 w-5 items-center justify-center rounded-full bg-white text-primary shadow transition-transform motion-reduce:transition-none",
            checked ? "translate-x-[22px]" : "translate-x-0.5",
          )}
        >
          {isLoading ? <Spinner className="h-3 w-3" /> : null}
        </span>
      </span>
    </button>
  );
}
