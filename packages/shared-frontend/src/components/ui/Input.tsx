import { forwardRef } from "react";
import { cn } from "../../utils/cn";

type Props = React.InputHTMLAttributes<HTMLInputElement>;

const Input = forwardRef<HTMLInputElement, Props>(({ className, ...props }, ref) => {
  return (
    <input
      ref={ref}
      className={cn(
        "w-full px-3 py-2 border border-input rounded-md bg-background text-foreground",
        className,
      )}
      {...props}
    />
  );
});

Input.displayName = "Input";

export default Input;
