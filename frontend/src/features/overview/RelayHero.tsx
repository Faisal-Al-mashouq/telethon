"use client";

import { ArrowRight, ChevronRight, UserRound } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import { AiTag } from "@/components/domain/AiTag";
import { buttonStyles } from "@/components/ui/Button";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { SampleTag } from "./SampleTag";
import type {
  AgentStats,
  OverviewStats,
  SentinelSummary,
  customersUpdated,
} from "./select";
import { SentinelLane } from "./SentinelLane";

type Stage = "detect" | "diagnose" | "approve" | "fix" | "tell";

/**
 * CaseRelay's own story as the page's hero: Detect (L0) → Diagnose (L1) → Approve (L2, you) →
 * Fix (the owner) → Tell (the customer), each with one live number. Approve is the only stage in
 * the accent, because nothing leaves Soob without a person. Sentinel runs underneath as its
 * own lane when the server is connected.
 */
export function RelayHero({
  stats,
  agents,
  told,
  l0Resolved,
  sentinel,
}: {
  stats: OverviewStats;
  agents: AgentStats;
  told: ReturnType<typeof customersUpdated>;
  /** L0's conversations closed on their own: seeded history, always tagged as sample. */
  l0Resolved: number;
  sentinel?: SentinelSummary;
}) {
  const t = useT("overview");
  const { locale } = useLocale();
  const headingId = useId();
  const n = (v: number) => formatNumber(v, locale);
  const href = (path: string) => `/${locale}/${path}`;

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-4 rounded-xl border border-line px-4 pt-3.5 pb-4"
    >
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <div className="space-y-0.5">
          <h2 id={headingId} className="text-sm font-semibold">
            {t("hero.heading")}
          </h2>
          <p className="text-xs text-fg-subtle">{t("hero.note")}</p>
        </div>
        <ul className="flex items-center gap-4 text-xs text-fg-subtle">
          <li className="flex items-center gap-1.5">
            <AiTag />
            {t("hero.legend.ai")}
          </li>
          <li className="flex items-center gap-1.5">
            <PersonTag />
            {t("hero.legend.person")}
          </li>
          <li className="flex items-center gap-1.5">
            <SampleTag />
            {t("hero.legend.sample")}
          </li>
        </ul>
      </header>

      <p className="sr-only">
        {t("hero.summary", {
          investigating: stats.investigating,
          review: stats.review,
          withOwner: stats.withOwner,
          opened: agents.l0.handedOver,
          told: told.customers,
        })}
      </p>

      <ol aria-label={t("hero.label")} className="grid grid-cols-5 gap-5">
        <StageCard
          stage="detect"
          index={0}
          href={href("agents")}
          tag={<AiTag />}
          name={t("hero.detect.name")}
          value={n(agents.l0.handedOver)}
          unit={t("hero.detect.unit")}
          sub={
            <span className="flex flex-wrap items-center gap-1.5">
              {t("hero.detect.resolved", { count: l0Resolved })}
              <SampleTag />
            </span>
          }
        />
        <StageCard
          stage="diagnose"
          index={1}
          href={href("console")}
          tag={<AiTag />}
          name={t("hero.diagnose.name")}
          value={n(stats.investigating)}
          unit={t("hero.diagnose.unit")}
          sub={t("hero.diagnose.sub", { count: agents.l1.verdicts })}
        />
        <ApproveCard stats={stats} sentinel={sentinel} />
        <StageCard
          stage="fix"
          index={3}
          href={href("incidents")}
          name={t("hero.fix.name")}
          value={n(stats.withOwner)}
          unit={t("hero.fix.unit")}
          sub={
            stats.ownerOverdue > 0 ? (
              <Alert>
                {t("hero.fix.overdue", { count: stats.ownerOverdue })}
              </Alert>
            ) : (
              t("hero.fix.fixed", { count: stats.fixed24h })
            )
          }
        />
        <StageCard
          stage="tell"
          index={4}
          href={href("incidents")}
          name={t("hero.tell.name")}
          value={n(told.customers)}
          unit={t("hero.tell.unit")}
          sub={
            told.customers === 0
              ? t("hero.tell.none")
              : t("hero.tell.split", { ack: told.ack, fixed: told.fixed })
          }
        />
      </ol>

      {sentinel && <SentinelLane summary={sentinel} />}
    </section>
  );
}

/** A person decides here: the human counterpart of the AI tag. */
function PersonTag({ className }: { className?: string }) {
  const t = useT("overview");
  return (
    <span
      className={cn(
        "inline-flex h-4 shrink-0 items-center gap-0.5 rounded-[5px] bg-current/10 px-1 text-[10px] font-semibold",
        className,
      )}
    >
      <UserRound aria-hidden="true" className="size-2.5" />
      {t("hero.person")}
    </span>
  );
}

function StepLabel({ stage, index }: { stage: Stage; index: number }) {
  const t = useT("overview");
  return (
    <span className="text-[11px] font-semibold text-fg-subtle uppercase ltr:tracking-wide">
      {index + 1} · {t(`hero.steps.${stage}`)}
    </span>
  );
}

function Chevron() {
  return (
    <ChevronRight
      aria-hidden="true"
      className="absolute -start-[1.125rem] top-1/2 size-4 -translate-y-1/2 text-fg-subtle rtl:-scale-x-100"
    />
  );
}

function Alert({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-danger-fg">
      <span
        aria-hidden="true"
        className="size-1.5 shrink-0 rounded-full bg-danger"
      />
      {children}
    </span>
  );
}

function Figure({
  value,
  unit,
  sub,
}: {
  value: string;
  unit: string;
  sub: ReactNode;
}) {
  return (
    <>
      <span className="tabular text-[1.75rem] leading-9 font-semibold tracking-tight text-fg">
        {value}
      </span>
      <span className="truncate text-xs text-fg-muted" title={unit}>
        {unit}
      </span>
      <span className="mt-auto pt-1.5 text-xs text-fg-subtle">{sub}</span>
    </>
  );
}

function StageCard({
  stage,
  index,
  href,
  tag,
  name,
  value,
  unit,
  sub,
}: {
  stage: Stage;
  index: number;
  href: string;
  tag?: ReactNode;
  name: string;
  value: string;
  unit: string;
  sub: ReactNode;
}) {
  return (
    <li data-stage={stage} className="relative min-w-0">
      {index > 0 && <Chevron />}
      <Link
        href={href}
        className="flex h-full flex-col rounded-xl px-4 pt-3 pb-3.5 ring-1 ring-line transition-colors hover:bg-sunk"
      >
        <span className="flex h-5 items-center justify-between gap-2">
          <StepLabel stage={stage} index={index} />
          {tag}
        </span>
        <span
          className="mt-0.5 truncate text-sm font-medium text-fg"
          title={name}
        >
          {name}
        </span>
        <Figure value={value} unit={unit} sub={sub} />
      </Link>
    </li>
  );
}

function ApproveCard({
  stats,
  sentinel,
}: {
  stats: OverviewStats;
  sentinel?: SentinelSummary;
}) {
  const t = useT("overview");
  const { locale } = useLocale();
  const waiting = sentinel?.awaiting;

  return (
    <li data-stage="approve" aria-current="step" className="relative min-w-0">
      <Chevron />
      <div className="flex h-full flex-col rounded-xl bg-accent-soft px-4 pt-3 pb-3.5 ring-[1.5px] ring-accent-line">
        <span className="flex h-5 items-center justify-between gap-2">
          <StepLabel stage="approve" index={2} />
          <PersonTag className="text-accent-fg" />
        </span>
        <span className="mt-0.5 truncate text-sm font-medium text-fg">
          {t("hero.approve.name")}
        </span>
        <span className="tabular text-[1.75rem] leading-9 font-semibold tracking-tight text-fg">
          {formatNumber(stats.review, locale)}
        </span>
        <span className="truncate text-xs text-fg-muted">
          {t("hero.approve.unit")}
        </span>
        <span className="pt-1.5 text-xs text-fg-subtle">
          {stats.overdue > 0 ? (
            <Alert>{t("hero.approve.overdue", { count: stats.overdue })}</Alert>
          ) : (
            t("hero.approve.onTime")
          )}
        </span>
        {waiting && waiting.count > 0 && (
          <Link
            href={`/${locale}/sentinel`}
            className="mt-1 truncate text-xs text-accent-fg underline decoration-accent-line underline-offset-2 hover:decoration-current"
          >
            {t("hero.approve.sentinel", {
              count: waiting.count,
              customers: formatNumber(waiting.customers, locale),
            })}
          </Link>
        )}
        <span className="mt-auto pt-3">
          <Link
            href={`/${locale}/console`}
            className={buttonStyles({ variant: "primary", size: "sm" })}
          >
            {stats.review > 0
              ? t("hero.approve.cta", { count: stats.review })
              : t("hero.approve.open")}
            <ArrowRight aria-hidden="true" className="rtl:-scale-x-100" />
          </Link>
        </span>
      </div>
    </li>
  );
}
