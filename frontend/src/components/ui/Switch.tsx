import { cn } from "@/lib/cn";

/** An on/off control. Give it a label, or point `aria-labelledby` at visible text. */
export function Switch({
  checked,
  onChange,
  label,
  tone = "accent",
  className,
  ...aria
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  label?: string;
  tone?: "accent" | "agg";
  className?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      {...aria}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150 motion-reduce:transition-none",
        checked
          ? tone === "agg"
            ? "border-agg bg-agg"
            : "border-accent bg-accent"
          : "border-line-input bg-sunk",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-3.5 rounded-full bg-white shadow-e1 transition-transform duration-150 motion-reduce:transition-none",
          checked
            ? "translate-x-[1.125rem] rtl:-translate-x-[1.125rem]"
            : "translate-x-0.5 rtl:-translate-x-0.5",
        )}
      />
    </button>
  );
}
