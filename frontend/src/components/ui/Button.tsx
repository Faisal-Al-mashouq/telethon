import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export const buttonStyles = cva(
  [
    "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap select-none",
    "transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out",
    "active:not-disabled:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-50",
    "[&_svg]:size-4 [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        primary:
          "bg-accent text-white shadow-e1 hover:not-disabled:bg-accent-hover",
        secondary:
          "border border-line-strong bg-surface text-fg shadow-e1 hover:not-disabled:border-fg-subtle hover:not-disabled:bg-sunk",
        ghost:
          "text-fg-muted hover:not-disabled:bg-sunk hover:not-disabled:text-fg",
        danger:
          "border border-danger-line bg-surface text-danger-fg hover:not-disabled:border-danger hover:not-disabled:bg-danger-soft",
        ink: "bg-ink-raised text-ink-fg hover:not-disabled:bg-ink-line",
      },
      size: {
        sm: "h-7 px-2.5 text-sm",
        md: "h-8 px-3 text-base",
        lg: "h-10 px-4 text-md",
        // 32px to look at, 40px to hit: the dense console's minimum target.
        icon: "relative size-8 after:absolute after:-inset-1 after:content-['']",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonStyles>;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    { className, variant, size, type = "button", ...props },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(buttonStyles({ variant, size }), className)}
        {...props}
      />
    );
  },
);
