"use client";

import {
  Bot,
  ChartColumn,
  Inbox,
  LayoutGrid,
  Layers,
  type LucideIcon,
  Radar,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { CURRENT_REVIEWER, people } from "@/data/fixtures";
import { reviewQueue } from "@/data/selectors";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import type { MessageKey } from "@/i18n/messages";
import { cn } from "@/lib/cn";
import { useNow } from "@/store/clock";
import { useDemo } from "@/store/demo";
import { AppearanceMenu } from "./AppearanceMenu";
import { LocaleToggle } from "./LocaleToggle";
import { RelayMark } from "./RelayMark";

const sections: {
  href: string;
  key: MessageKey<"common">;
  icon: LucideIcon;
}[] = [
  { href: "overview", key: "nav.overview", icon: LayoutGrid },
  { href: "console", key: "nav.console", icon: Inbox },
  { href: "incidents", key: "nav.incidents", icon: Layers },
  { href: "sentinel", key: "nav.sentinel", icon: Radar },
  { href: "scorecard", key: "nav.scorecard", icon: ChartColumn },
  { href: "agents", key: "nav.agents", icon: Bot },
];

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("");
}

/** Soob's internal frame: an icon rail on the start side, the screen beside it. */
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
    <div className="flex min-h-[calc(100dvh-var(--presenter-h))] gap-2 p-2">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow-e2"
      >
        {t("app.skip")}
      </a>
      <header className="sticky top-2 z-30 flex h-[calc(100dvh-var(--presenter-h)-1rem)] w-16 shrink-0 flex-col items-center self-start py-2">
        <Link
          href={`/${locale}/overview`}
          aria-label={t("app.name")}
          title={t("app.name")}
          className="grid size-9 place-items-center rounded-lg bg-surface text-accent-fg shadow-e1"
        >
          <RelayMark />
        </Link>
        <nav
          aria-label={t("nav.primary")}
          className="mt-6 flex flex-col items-center gap-1"
        >
          {sections.map(({ href: section, key, icon: Icon }) => {
            const href = `/${locale}/${section}`;
            const current =
              pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={section}
                href={href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "relative flex w-14 flex-col items-center gap-1 rounded-lg py-2 text-[11px] leading-none font-medium transition-colors",
                  current
                    ? "bg-selected text-fg shadow-e1"
                    : "text-fg-muted hover:bg-sunk hover:text-fg",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className={cn("size-[18px]", current && "text-accent-fg")}
                  strokeWidth={1.75}
                />
                {t(key)}
                {section === "console" &&
                  pending !== undefined &&
                  pending > 0 && (
                    <span className="tabular absolute end-1.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] leading-none font-semibold text-on-accent">
                      {pending}
                    </span>
                  )}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto flex flex-col items-center gap-3">
          <AppearanceMenu />
          <LocaleToggle className="h-auto w-14 flex-col gap-1 px-0 py-2 text-[11px] leading-none" />
          <span
            className="grid size-8 place-items-center rounded-full bg-surface text-xs font-semibold text-fg-muted shadow-e1"
            title={t("nav.reviewer", { name: l(reviewer.name) })}
          >
            <span aria-hidden="true">{initials(reviewer.name.en)}</span>
            <span className="sr-only">
              {t("nav.reviewer", { name: l(reviewer.name) })}
            </span>
          </span>
        </div>
      </header>
      <main id="main" className="flex min-w-0 flex-1 flex-col">
        {children}
      </main>
    </div>
  );
}
