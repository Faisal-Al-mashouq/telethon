import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * The two regions of a frame: the live UI (1240 artboard px wide) and the side column (600). Each
 * step view returns one of each; DemoStage lays them side by side (mirrored in Arabic).
 */
export function LiveRegion({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-region="live"
      className={cn(
        "flex min-h-0 min-w-0 flex-col gap-8 py-10 pe-12",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SideRegion({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-region="side"
      className={cn(
        "flex min-h-0 min-w-0 flex-col justify-center gap-8 border-s border-line py-10 ps-12",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** A small uppercase label over a block; 22 px is the stage's smallest type. */
export function Eyebrow({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "text-[22px] font-semibold tracking-wide text-fg-muted uppercase",
        className,
      )}
    >
      {children}
    </p>
  );
}

/** A big figure with its label under it, for the side column's number panels. */
export function Figure({
  value,
  label,
  tone = "fg",
  size = "lg",
}: {
  value: ReactNode;
  label: ReactNode;
  tone?: "fg" | "danger" | "success" | "accent" | "warning";
  size?: "lg" | "md";
}) {
  return (
    <div className="flex flex-col gap-3">
      <span
        className={cn(
          "tabular font-semibold",
          size === "lg" ? "text-[120px]" : "text-[72px]",
          // After the size, or tailwind-merge drops it (see BigNumber).
          "leading-none",
          tone === "danger" && "text-danger-fg",
          tone === "success" && "text-success-fg",
          tone === "accent" && "text-accent-fg",
          tone === "warning" && "text-warning-fg",
        )}
      >
        {value}
      </span>
      <span className="text-[28px] leading-tight text-fg-muted">{label}</span>
    </div>
  );
}
