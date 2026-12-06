import { cn } from "@/lib/cn";

/** Four hops, one hand-off: the CaseRelay mark. Mirrors in RTL with the reading direction. */
export function RelayMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={cn("size-5 rtl:-scale-x-100", className)}
      fill="none"
    >
      <circle cx="4" cy="12" r="2.25" fill="currentColor" opacity="0.45" />
      <circle cx="10" cy="12" r="2.25" fill="currentColor" opacity="0.65" />
      <circle cx="16" cy="12" r="2.25" fill="currentColor" opacity="0.85" />
      <path
        d="M18.5 7.5 22 12l-3.5 4.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
