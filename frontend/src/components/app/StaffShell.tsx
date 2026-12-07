"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { CURRENT_REVIEWER, people } from "@/data/fixtures";
import { reviewQueue } from "@/data/selectors";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { useNow } from "@/store/clock";
import { useDemo } from "@/store/demo";
import { LocaleToggle } from "./LocaleToggle";
import { RelayMark } from "./RelayMark";

const sections = [
  { href: "console", key: "nav.console" },
  { href: "incidents", key: "nav.incidents" },
  { href: "scorecard", key: "nav.scorecard" },
] as const;

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("");
}

/** Soob's internal frame: console, incidents, scorecard. */
export function StaffShell({ children }: { children: ReactNode }) {
  const { locale } = useLocale();
  const t = useT("common");
  const l = useL();
  const pathname = usePathname() ?? "";
  const now = useNow();
  const pending = useDemo((s) =>
    s.ready ? reviewQueue(s.data, now).length : undefined,
  );
  const reviewer = people[CURRENT_REVIEWER];

  return (
    <div className="flex min-h-[calc(100dvh-var(--presenter-h))] flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow-e2"
      >
        {t("app.skip")}
      </a>
      <header
        data-surface="ink"
        className="sticky top-0 z-30 bg-ink text-ink-fg"
      >
        <div className="flex h-12 items-center gap-6 px-4">
          <Link
            href={`/${locale}/console`}
            className="flex items-center gap-2 rounded-sm"
          >
            <RelayMark className="text-accent-line" />
            <span className="text-md font-semibold tracking-tight" dir="ltr">
              {t("app.name")}
            </span>
            <span className="hidden text-sm text-ink-fg-muted md:inline">
              {t("app.tagline")}
            </span>
          </Link>
          <nav
            aria-label={t("nav.primary")}
            className="flex h-full items-stretch gap-1"
          >
            {sections.map((s) => {
              const href = `/${locale}/${s.href}`;
              const current =
                pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={s.href}
                  href={href}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "relative flex items-center gap-2 px-3 text-sm font-medium text-ink-fg-muted transition-colors hover:text-ink-fg",
                    "after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-transparent",
                    current && "text-ink-fg after:bg-accent-line",
                  )}
                >
                  {t(s.key)}
                  {s.href === "console" &&
                    pending !== undefined &&
                    pending > 0 && (
                      <span className="tabular min-w-5 rounded-full bg-ink-raised px-1.5 text-center text-xs leading-5 text-ink-fg">
                        {pending}
                      </span>
                    )}
                </Link>
              );
            })}
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <LocaleToggle tone="dark" />
            <span
              className="flex items-center gap-2 rounded-md px-2 py-1 text-sm text-ink-fg-muted"
              title={t("nav.reviewer", { name: l(reviewer.name) })}
            >
              <span
                aria-hidden
                className="grid size-7 place-items-center rounded-full bg-ink-raised text-xs font-semibold text-ink-fg"
              >
                {initials(reviewer.name.en)}
              </span>
              <span className="hidden lg:inline">{l(reviewer.name)}</span>
              <span className="sr-only lg:hidden">
                {t("nav.reviewer", { name: l(reviewer.name) })}
              </span>
            </span>
          </div>
        </div>
      </header>
      <main id="main" className="flex min-h-0 flex-1 flex-col">
        {children}
      </main>
    </div>
  );
}
