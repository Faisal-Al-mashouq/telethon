import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/** A keyboard key hint. Keys are Latin, so they stay LTR inside Arabic text. */
export function Kbd({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      dir="ltr"
      className={cn(
        "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-sm border border-current/25 px-1 font-mono text-[11px] leading-none font-medium opacity-80",
        className,
      )}
      {...props}
    />
  );
}
