"use client";

import { Bot, Timer } from "lucide-react";
import Link from "next/link";
import { useScreenState } from "@/components/app/useScreenState";
import { Chip } from "@/components/ui/Chip";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { aggregators, PORTAL_AGGREGATOR, people } from "@/data/fixtures";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { useNow } from "@/store/clock";
import { useDemo } from "@/store/demo";
import { FixedCases, OpenCases } from "./CaseTable";
import { portalCases } from "./select";

export const pageFrame = "mx-auto w-full max-w-6xl px-8 pt-7 pb-12";

/** Nova's inbox: cases Soob approved to them, open ones first. */
export function AggregatorCasesScreen() {
  const t = useT("aggregator");
  const tc = useT("common");
  const l = useL();
  const { locale } = useLocale();
  const { state, retry } = useScreenState();
  const data = useDemo((s) => s.data);
  const now = useNow();
  const partner = aggregators[PORTAL_AGGREGATOR];

  if (state === "loading") return <ListSkeleton label={tc("states.loading")} />;

  const { open, fixed } =
    state === "empty"
      ? { open: [], fixed: [] }
      : portalCases(data, PORTAL_AGGREGATOR);
  const waiting = open.reduce((n, ac) => n + ac.customerCount, 0);
  const agentName = l(people["nova-agent"].name);

  return (
    <div className={pageFrame}>
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="max-w-2xl space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">
            {t("list.title")}
          </h1>
          <p className="text-base text-fg-muted">{t("list.intro")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Chip size="md">
            <span className="inline-flex items-center gap-1">
              <Timer aria-hidden="true" className="size-3.5" />
              {t("list.responseTime", { hours: partner.slaHours })}
            </span>
          </Chip>
          {partner.agentConnected && (
            <Link
              href={`/${locale}/aggregator/mcp`}
              className="rounded-sm outline-none focus-visible:shadow-ring-accent"
            >
              <Chip size="md" tone={data.agentAuto ? "agg" : "neutral"} dot>
                <span className="inline-flex items-center gap-1">
                  <Bot aria-hidden="true" className="size-3.5" />
                  {data.agentAuto
                    ? t("list.agentOn", { name: agentName })
                    : t("list.agentOff", { name: agentName })}
                </span>
              </Chip>
            </Link>
          )}
        </div>
      </header>

      {state === "error" ? (
        <div className="mt-8 rounded-lg border border-line bg-surface shadow-e1">
          <StatePanel kind="error" onRetry={retry} />
        </div>
      ) : (
        <>
          <section aria-labelledby="open-heading" className="mt-8 space-y-3">
            <div className="flex items-baseline gap-3">
              <h2 id="open-heading" className="text-md font-semibold">
                {t("list.openHeading")}{" "}
                <span className="tabular text-fg-subtle">{open.length}</span>
              </h2>
              {open.length > 0 && (
                <span className="text-sm text-fg-muted">
                  {t("list.customersWaiting", { count: waiting })}
                </span>
              )}
            </div>
            {open.length === 0 ? (
              <div className="rounded-lg border border-dashed border-line-strong bg-surface">
                <StatePanel
                  kind="empty"
                  title={t("list.emptyTitle")}
                  body={t("list.emptyBody")}
                  className="py-10"
                />
              </div>
            ) : (
              <OpenCases cases={open} now={now} />
            )}
          </section>

          {fixed.length > 0 && (
            <section
              aria-labelledby="fixed-heading"
              className="mt-10 space-y-3"
            >
              <h2 id="fixed-heading" className="text-md font-semibold">
                {t("list.fixedHeading")}
              </h2>
              <FixedCases cases={fixed} now={now} />
            </section>
          )}
        </>
      )}
    </div>
  );
}

function ListSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className={pageFrame}>
      <Skeleton className="h-7 w-56" />
      <Skeleton className="mt-3 h-4 w-[32rem] max-w-full" />
      <Skeleton className="mt-10 h-5 w-24" />
      <div className="mt-3 space-y-2 rounded-lg border border-line bg-surface p-5">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    </div>
  );
}
