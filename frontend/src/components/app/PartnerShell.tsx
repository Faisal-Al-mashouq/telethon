"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { aggregators, PORTAL_AGGREGATOR } from "@/data/fixtures";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { LocaleToggle } from "./LocaleToggle";
import { RelayMark } from "./RelayMark";

/** The aggregator's side of the bridge. Lighter frame and their brand, so it never reads as Soob's console. */
export function PartnerShell({ children }: { children: ReactNode }) {
  const { locale } = useLocale();
  const t = useT("aggregator");
  const common = useT("common");
  const l = useL();
  const pathname = usePathname() ?? "";
  const base = `/${locale}/aggregator`;
  const onMcp = pathname.startsWith(`${base}/mcp`);
  const links = [
    { href: base, label: t("shell.cases"), current: !onMcp },
    { href: `${base}/mcp`, label: t("shell.mcp"), current: onMcp },
  ];

  return (
    <div className="flex min-h-[calc(100dvh-var(--presenter-h))] flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow-e2"
      >
        {common("app.skip")}
      </a>
      <header className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="flex h-14 items-center gap-6 px-4">
          <Link href={base} className="flex items-center gap-2.5 rounded-sm">
            <span
              aria-hidden
              className="grid size-8 place-items-center rounded-lg bg-agg text-sm font-bold text-white"
            >
              N
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-md font-semibold">
                {l(aggregators[PORTAL_AGGREGATOR].name)}
              </span>
              <span className="text-xs text-fg-muted">{t("shell.portal")}</span>
            </span>
          </Link>
          <nav
            aria-label={t("shell.nav")}
            className="flex h-full items-stretch gap-1"
          >
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={link.current ? "page" : undefined}
                className={cn(
                  "relative flex items-center px-3 text-sm font-medium text-fg-muted transition-colors hover:text-fg",
                  "after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full",
                  link.current && "text-agg-fg after:bg-agg",
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-3">
            <span className="hidden items-center gap-1.5 text-xs text-fg-subtle md:flex">
              <RelayMark className="size-4" />
              {t("shell.poweredBy")}
            </span>
            <LocaleToggle />
          </div>
        </div>
      </header>
      <main id="main" className="flex min-h-0 flex-1 flex-col">
        {children}
      </main>
    </div>
  );
}
