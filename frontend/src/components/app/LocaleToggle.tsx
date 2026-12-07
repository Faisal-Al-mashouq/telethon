"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Languages } from "lucide-react";
import { otherLocale, swapLocaleInPath } from "@/i18n/config";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";

type Props = { tone?: "light" | "dark"; className?: string };

/** Same screen, other language. Always visible in every shell. */
export function LocaleToggle(props: Props) {
  // The query only matters after hydration, so prerendered pages link without it.
  return (
    <Suspense fallback={<ToggleLink {...props} query="" />}>
      <WithQuery {...props} />
    </Suspense>
  );
}

function WithQuery(props: Props) {
  return <ToggleLink {...props} query={useSearchParams().toString()} />;
}

function ToggleLink({
  tone = "light",
  className,
  query,
}: Props & { query: string }) {
  const { locale } = useLocale();
  const t = useT("common");
  const pathname = usePathname();
  const target = otherLocale(locale);
  const href =
    swapLocaleInPath(pathname ?? "/", target) + (query ? `?${query}` : "");

  // A full page load, not a client navigation: the root layout (lang, dir, the appearance script)
  // is rendered fresh by the server, so React never re-renders its inline <script> in the browser.
  return (
    <a
      href={href}
      lang={target}
      hrefLang={target}
      aria-label={t("locale.switchLabel")}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium transition-colors",
        tone === "dark"
          ? "text-ink-fg hover:bg-ink-raised"
          : "text-fg-muted hover:bg-sunk hover:text-fg",
        className,
      )}
    >
      <Languages aria-hidden className="size-4" strokeWidth={1.75} />
      {t("locale.switchTo")}
    </a>
  );
}
