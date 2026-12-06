import { cn } from "@/lib/cn";

/** A placeholder block for the loading state. Pulses gently; still under reduced motion. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-sm bg-line motion-reduce:animate-none",
        className,
      )}
    />
  );
}
