"use client";

import { ArrowRight, ChevronRight, UserRound } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import { AiTag } from "@/components/domain/AiTag";
import { buttonStyles } from "@/components/ui/Button";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import type { StageKey } from "@/data/overviewHistory";
import { formatNumber } from "@/lib/format";
import { SampleTag } from "./SampleTag";
import type {
  AgentStats,
  OverviewStats,
  SentinelView,
  customersUpdated,
} from "./select";
import { SentinelLane } from "./SentinelLane";
import { TileTrend } from "./TileTrend";

type Stage = StageKey;

/** The surface every Overview card sits on, as on Sentinel and Scorecard. */
export const cardSurface = "border border-line bg-surface shadow-e1";

/**
 * CaseRelay's own story as the page's hero: Report (L0) → Diagnose (L1) → Approve (L2, you) →
 * Fix (the owner) → Tell (the customer). Each stage leads with what it did in the last 24 hours
 * and says what sits there now underneath; Approve leads with what waits for the reviewer, and
 * is the only stage in the accent, because nothing leaves Soob without a person. Each card is
 * drawn like the old stat tiles: the big figure on the start side, its seven-day trend line on
 * the end side (six seeded days, then today's live figure). Sentinel runs underneath as its own
 * lane when the server is connected.
 */
export function RelayHero({
  stats,
  agents,
  told,
  l0Resolved,
  trends,
  sentinel,
}: {
  stats: OverviewStats;
  agents: AgentStats;
  told: ReturnType<typeof customersUpdated>;
  /** L0's conversations closed on their own: seeded history, always tagged as sample. */
  l0Resolved: number;
  /** Each stage's last seven days, ending on the figure it shows. Sample, said in the legend. */
  trends?: Record<Stage, number[]>;
  /** Undefined in local mode, where Sentinel can't run. */
  sentinel?: SentinelView;
}) {
  const t = useT("overview");
  const { locale } = useLocale();
  const headingId = useId();
  const n = (v: number) => formatNumber(v, locale);
  const href = (path: string) => `/${locale}/${path}`;
  const linkLabel = (
    stage: Stage,
    value: number,
    unit: string,
    page: "agents" | "console",
  ) =>
    t("hero.open", {
      name: t(`hero.steps.${stage}`),
      value: n(value),
      unit,
      page: t(`hero.pages.${page}`),
    });

  const reportUnit = t("hero.report.unit");
  const diagnoseUnit = t("hero.diagnose.unit");

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <div className="space-y-0.5">
          <h2 id={headingId} className="text-sm font-semibold">
            {t("hero.heading")}
          </h2>
          <p className="text-xs text-fg-muted">{t("hero.note")}</p>
        </div>
        <ul className="flex items-center gap-4 text-xs text-fg-muted">
          <li className="flex items-center gap-1.5">
            <AiTag />
            {t("hero.legend.ai")}
          </li>
          <li className="flex items-center gap-1.5">
            <PersonTag className="text-fg-muted" />
            {t("hero.legend.person")}
          </li>
          <li className="flex items-center gap-1.5">
            <SampleTag />
            {t("hero.legend.sample")}
          </li>
        </ul>
      </header>

      <p className="sr-only">
        {[
          t("hero.summary.day", {
            opened: t("hero.summary.opened", { count: agents.l0.handedOver }),
            diagnosed: t("hero.summary.diagnosed", {
              count: agents.l1.verdicts,
            }),
            fixed: t("hero.summary.fixed", { count: stats.fixed24h }),
            told: t("hero.summary.told", { count: told.customers }),
          }),
          t("hero.summary.now", {
            investigating: t("hero.summary.investigating", {
              count: stats.investigating,
            }),
            review: t("hero.summary.review", { count: stats.review }),
            withOwner: t("hero.summary.withOwner", {
              count: stats.withOwner,
            }),
          }),
        ].join(" ")}
      </p>

      <ol aria-label={t("hero.label")} className="grid grid-cols-5 gap-5">
        <StageCard
          stage="report"
          trend={trends?.report}
          index={0}
          link={{
            href: href("agents"),
            label: linkLabel(
              "report",
              agents.l0.handedOver,
              reportUnit,
              "agents",
            ),
          }}
          tag={<AiTag />}
          name={t("hero.report.name")}
          value={n(agents.l0.handedOver)}
          unit={reportUnit}
          sub={
            <span className="flex flex-wrap items-center gap-1.5">
              {t("hero.report.resolved", { count: l0Resolved })}
              <SampleTag />
            </span>
          }
        />
        <StageCard
          stage="diagnose"
          trend={trends?.diagnose}
          index={1}
          link={{
            href: href("console"),
            label: linkLabel(
              "diagnose",
              agents.l1.verdicts,
              diagnoseUnit,
              "console",
            ),
          }}
          tag={<AiTag />}
          name={t("hero.diagnose.name")}
          value={n(agents.l1.verdicts)}
          unit={diagnoseUnit}
          sub={t("hero.diagnose.now", { count: stats.investigating })}
        />
        <ApproveCard stats={stats} trend={trends?.approve} />
        <StageCard
          stage="fix"
          trend={trends?.fix}
          index={3}
          name={t("hero.fix.name")}
          value={n(stats.fixed24h)}
          unit={t("hero.fix.unit")}
          sub={
            <>
              <span className="block">
                {t("hero.fix.now", { count: stats.withOwner })}
              </span>
              {stats.ownerOverdue > 0 && (
                <Alert>
                  {t("hero.fix.overdue", { count: stats.ownerOverdue })}
                </Alert>
              )}
            </>
          }
        />
        <StageCard
          stage="tell"
          trend={trends?.tell}
          index={4}
          name={t("hero.tell.name")}
          value={n(told.customers)}
          unit={t("hero.tell.unit", { count: told.customers })}
          sub={
            told.customers === 0
              ? t("hero.tell.none")
              : t("hero.tell.split", { ack: told.ack, fixed: told.fixed })
          }
        />
      </ol>

      {sentinel && <SentinelLane sentinel={sentinel} />}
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
    <span className="text-[11px] font-semibold text-fg-muted uppercase ltr:tracking-wide">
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

/** The old stat tile's row: the big figure on the start side, its trend on the end side. */
function Figure({
  value,
  unit,
  sub,
  trend,
  accent = false,
}: {
  value: string;
  unit: string;
  sub: ReactNode;
  trend?: number[];
  accent?: boolean;
}) {
  return (
    <>
      <span
        data-figure-row=""
        className="mt-1.5 flex items-end justify-between gap-3"
      >
        <span
          data-figure=""
          className="tabular text-[1.75rem] leading-9 font-semibold tracking-tight text-fg"
        >
          {value}
        </span>
        {trend && (
          <span className="mb-1">
            <TileTrend points={trend} accent={accent} />
          </span>
        )}
      </span>
      <span className="truncate text-xs text-fg-muted" title={unit}>
        {unit}
      </span>
      <span className="mt-auto pt-2 text-xs text-fg-muted">{sub}</span>
    </>
  );
}

function StageCard({
  stage,
  index,
  link,
  tag,
  name,
  value,
  unit,
  sub,
  trend,
}: {
  stage: Stage;
  index: number;
  /** Only stages with a page of their own link out; the label is the card in a few words. */
  link?: { href: string; label: string };
  tag?: ReactNode;
  name: string;
  value: string;
  unit: string;
  sub: ReactNode;
  trend?: number[];
}) {
  const body = (
    <>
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
      <Figure value={value} unit={unit} sub={sub} trend={trend} />
    </>
  );
  const box = cn(
    "flex h-full flex-col rounded-xl px-4 pt-3 pb-3.5",
    cardSurface,
  );
  return (
    <li data-stage={stage} className="relative min-w-0">
      {index > 0 && <Chevron />}
      {link ? (
        <Link
          href={link.href}
          aria-label={link.label}
          className={cn(box, "transition-colors hover:bg-sunk")}
        >
          {body}
        </Link>
      ) : (
        <div className={box}>{body}</div>
      )}
    </li>
  );
}

function ApproveCard({
  stats,
  trend,
}: {
  stats: OverviewStats;
  trend?: number[];
}) {
  const t = useT("overview");
  const { locale } = useLocale();

  return (
    <li data-stage="approve" className="relative min-w-0">
      <Chevron />
      <div className="h-full rounded-xl bg-surface shadow-e1">
        <div className="flex h-full flex-col rounded-xl bg-accent-soft px-4 pt-3 pb-3.5 ring-[1.5px] ring-accent-line">
          <span className="flex h-5 items-center justify-between gap-2">
            <StepLabel stage="approve" index={2} />
            <PersonTag className="text-accent-fg" />
          </span>
          <span className="mt-0.5 truncate text-sm font-medium text-fg">
            {t("hero.approve.name")}
          </span>
          <Figure
            value={formatNumber(stats.review, locale)}
            trend={trend}
            accent
            unit={t("hero.approve.unit")}
            sub={
              stats.overdue > 0 ? (
                <Alert>
                  {t("hero.approve.overdue", { count: stats.overdue })}
                </Alert>
              ) : (
                t("hero.approve.onTime")
              )
            }
          />
          <span className="pt-3">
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
      </div>
    </li>
  );
}
