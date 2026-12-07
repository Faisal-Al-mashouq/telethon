import { Headset, type LucideIcon, ScanSearch, UserCheck } from "lucide-react";
import { cn } from "@/lib/cn";

type Layer = "l0" | "l1" | "l2";

const icons: Record<Layer, LucideIcon> = {
  l0: Headset,
  l1: ScanSearch,
  l2: UserCheck,
};

/** The icon tile for a support layer: L0 talks, L1 investigates, L2 is the person who approves. */
export function AgentGlyph({
  agent,
  size = "md",
}: {
  agent: Layer;
  size?: "md" | "lg";
}) {
  const Icon = icons[agent];
  return (
    <span
      aria-hidden="true"
      data-agent={agent}
      className={cn(
        "grid shrink-0 place-items-center rounded-lg",
        agent === "l2"
          ? "bg-sunk text-fg-muted"
          : "bg-accent-soft text-accent-fg",
        size === "lg" ? "size-11 rounded-xl" : "size-8",
      )}
    >
      <Icon
        className={size === "lg" ? "size-5" : "size-4"}
        strokeWidth={1.75}
      />
    </span>
  );
}
