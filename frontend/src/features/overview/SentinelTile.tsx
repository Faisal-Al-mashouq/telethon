"use client";

import { ArrowUpRight, Radar } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiBaseUrl } from "@/data/api";
import {
  createSentinelApi,
  type SentinelApi,
} from "@/features/sentinel/sentinelApi";
import { useLocale, useT } from "@/i18n/I18nProvider";

const backend: Pick<SentinelApi, "state"> | undefined = (() => {
  const url = apiBaseUrl();
  return url ? createSentinelApi(url) : undefined;
})();

interface Summary {
  incidents: number;
  fixed: number;
  contacts: number;
  subscribers: number;
}

/**
 * Overview's read-only window on Sentinel (DESIGN.md §9): what it caught before anyone called.
 * Polls the server's state, so it never opens a second stream; hidden in local mode and while
 * the server can't be reached.
 */
export function SentinelTile({
  api = backend,
  intervalMs = 5_000,
}: {
  api?: Pick<SentinelApi, "state">;
  intervalMs?: number;
}) {
  const t = useT("overview");
  const { locale } = useLocale();
  const [summary, setSummary] = useState<Summary>();

  useEffect(() => {
    if (!api) return;
    let live = true;
    const load = () =>
      api.state().then(
        (s) => {
          if (!live) return;
          setSummary({
            incidents: s.incidents.length,
            fixed: s.counters.verified,
            contacts: s.counters.inboundContacts,
            subscribers: s.live.subscribers,
          });
        },
        () => {
          if (live) setSummary(undefined);
        },
      );
    void load();
    const timer = setInterval(() => void load(), intervalMs);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [api, intervalMs]);

  if (!api || !summary) return null;

  const parts =
    summary.incidents === 0
      ? [t("sentinel.clear", { count: summary.subscribers })]
      : [
          `${t("sentinel.caught")}: ${t("sentinel.incidents", { count: summary.incidents })}`,
          t("sentinel.fixed", { count: summary.fixed }),
          t("sentinel.contacts", { count: summary.contacts }),
        ];

  return (
    <Link
      href={`/${locale}/sentinel`}
      className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 transition-colors hover:bg-sunk"
    >
      <Radar aria-hidden="true" className="size-4 shrink-0 text-accent" />
      <span className="text-sm font-semibold text-fg">
        {t("sentinel.heading")}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm text-fg-muted">
        {parts.join(" · ")}
      </span>
      <span className="inline-flex items-center gap-1 text-xs text-fg-muted">
        {t("sentinel.open")}
        <ArrowUpRight
          aria-hidden="true"
          className="size-3.5 rtl:-scale-x-100"
        />
      </span>
    </Link>
  );
}
