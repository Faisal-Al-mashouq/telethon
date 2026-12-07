"use client";

import { ArrowLeft, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { useScreenState } from "@/components/app/useScreenState";
import { SlaTimer } from "@/components/domain/SlaTimer";
import { Chip } from "@/components/ui/Chip";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { PORTAL_AGGREGATOR } from "@/data/fixtures";
import { scenarios } from "@/data/scenarios";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { formatWhen } from "@/lib/format";
import { useNow } from "@/store/clock";
import { useDemo } from "@/store/demo";
import { AggStatusChip } from "./AggStatusChip";
import { pageFrame } from "./AggregatorCasesScreen";
import { CaseThread } from "./CaseThread";
import { EvidencePack } from "./EvidencePack";
import { PostFixForm } from "./PostFixForm";
import { ReturnCaseForm } from "./ReturnCaseForm";
import { SlaProgress } from "./SlaProgress";
import { evidencePack, portalCase } from "./select";

/** One case as the partner sees it: timer, Soob's evidence pack, the thread and the fix form. */
export function AggregatorCaseScreen({ id }: { id: string }) {
  const t = useT("aggregator");
  const tc = useT("common");
  const l = useL();
  const { locale } = useLocale();
  const { state, retry } = useScreenState();
  const data = useDemo((s) => s.data);
  const now = useNow();

  if (state === "loading") return <CaseSkeleton label={tc("states.loading")} />;

  const back = <BackLink />;
  if (state === "error")
    return (
      <Frame back={back}>
        <StatePanel kind="error" onRetry={retry} />
      </Frame>
    );
  if (state === "empty")
    return (
      <Frame back={back}>
        <StatePanel
          kind="empty"
          title={t("list.emptyTitle")}
          body={t("list.emptyBody")}
        />
      </Frame>
    );

  const ac = portalCase(data, PORTAL_AGGREGATOR, id);
  if (!ac)
    return (
      <Frame back={back}>
        <StatePanel kind="not-found" body={t("detail.notFoundBody")} />
      </Frame>
    );

  const fixed = ac.status === "fixed";
  return (
    <div className={pageFrame}>
      {back}
      <header className="mt-3 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div className="max-w-3xl min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span dir="ltr" className="font-mono text-sm text-fg-muted">
              {ac.id}
            </span>
            <AggStatusChip status={ac.status} size="md" />
            <Chip size="md">
              <span className="inline-flex items-center gap-1">
                <Users aria-hidden="true" className="size-3.5" />
                {tc("customers", { count: ac.customerCount })}
              </span>
            </Chip>
            <span className="text-sm text-fg-muted">
              {t("detail.received", {
                time: formatWhen(ac.sentAt, now, locale),
              })}
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-balance">
            {l(scenarios[ac.scenarioId].title)}
          </h1>
        </div>
        <div className="w-72 space-y-1.5 rounded-lg border border-line bg-surface px-4 py-3 shadow-e1">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-xs font-medium text-fg-muted">
              {fixed ? t("list.columns.fixedIn") : t("detail.timeLeft")}
            </span>
            <span className="tabular text-xs text-fg-subtle">
              {fixed && ac.stoppedAt !== undefined
                ? t("detail.fixedAt", {
                    time: formatWhen(ac.stoppedAt, now, locale),
                  })
                : t("detail.due", {
                    time: formatWhen(ac.slaDueAt, now, locale),
                  })}
            </span>
          </div>
          <SlaTimer
            dueAt={ac.slaDueAt}
            now={now}
            startedAt={ac.sentAt}
            stoppedAt={ac.stoppedAt}
            icon
            className="text-lg font-semibold"
          />
          <SlaProgress
            sentAt={ac.sentAt}
            dueAt={ac.slaDueAt}
            now={now}
            stoppedAt={ac.stoppedAt}
          />
        </div>
      </header>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <EvidencePack pack={evidencePack(data, ac)} />
        <div className="space-y-4">
          <section
            aria-labelledby="thread-heading"
            className="rounded-lg border border-line bg-surface p-4 shadow-e1"
          >
            <h2 id="thread-heading" className="mb-4 text-md font-semibold">
              {t("thread.heading")}
            </h2>
            <CaseThread thread={ac.thread} />
          </section>
          {ac.status !== "returned" && <PostFixForm ac={ac} />}
          <ReturnCaseForm ac={ac} />
        </div>
      </div>
    </div>
  );
}

function BackLink() {
  const t = useT("aggregator");
  const { locale } = useLocale();
  return (
    <Link
      href={`/${locale}/nova`}
      className="inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-fg-muted hover:text-fg"
    >
      <ArrowLeft aria-hidden="true" className="size-4 rtl:-scale-x-100" />
      {t("detail.back")}
    </Link>
  );
}

function Frame({ back, children }: { back: ReactNode; children: ReactNode }) {
  return (
    <div className={pageFrame}>
      {back}
      <div className="mt-4 rounded-lg border border-line bg-surface shadow-e1">
        {children}
      </div>
    </div>
  );
}

function CaseSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className={pageFrame}>
      <Skeleton className="h-4 w-20" />
      <Skeleton className="mt-5 h-5 w-64" />
      <Skeleton className="mt-3 h-8 w-[36rem] max-w-full" />
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <Skeleton className="h-[32rem] w-full rounded-lg" />
        <div className="space-y-4">
          <Skeleton className="h-64 w-full rounded-lg" />
          <Skeleton className="h-48 w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}
