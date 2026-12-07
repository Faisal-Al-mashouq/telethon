import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

/** The centred column every staff page sits in, so titles and cards line up between pages. */
export const pageContainerClass =
  "mx-auto w-full max-w-[80rem] space-y-6 px-6 py-6";

export function PageContainer({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-page-container=""
      className={cn(pageContainerClass, className)}
      {...props}
    />
  );
}

/** A page's title and one-line subtitle, with an optional aside at the end of the row. */
export function PageHeader({
  title,
  subtitle,
  aside,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold text-fg">{title}</h1>
        {subtitle && <p className="text-sm text-fg-muted">{subtitle}</p>}
      </div>
      {aside}
    </header>
  );
}
