"use client";

import { Lock, TriangleAlert, Users } from "lucide-react";
import type { ReactNode } from "react";
import { AiTag } from "@/components/domain/AiTag";
import {
  ConfidenceMeter,
  confidenceLevel,
} from "@/components/domain/ConfidenceMeter";
import { HumanStamp } from "@/components/domain/HumanStamp";
import { Chip } from "@/components/ui/Chip";
import { people } from "@/data/fixtures";
import { LogLines } from "@/features/console/LogLines";
import { Sparkline } from "@/features/console/Sparkline";
import { TraceWaterfall } from "@/features/console/TraceWaterfall";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { formatNumber } from "@/lib/format";
import type { EvidencePackData } from "./select";

/** What Soob shares with the owner: the approved diagnosis and the machine evidence, nothing personal. */
export function EvidencePack({ pack }: { pack: EvidencePackData }) {
  const t = useT("aggregator");
  const l = useL();
  const { locale } = useLocale();
  const { verdict, evidence } = pack;
  const low = confidenceLevel(verdict.confidence) === "low";
  return (
    <section
      aria-labelledby="pack-heading"
      className="rounded-lg border border-line bg-surface shadow-e1"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-5 py-3">
        <h2 id="pack-heading" className="text-md font-semibold">
          {t("pack.heading")}
        </h2>
        <Chip tone="accent">{t("pack.from")}</Chip>
        <span className="ms-auto inline-flex items-center gap-1.5 text-xs text-fg-muted">
          <Lock aria-hidden="true" className="size-3.5 shrink-0" />
          {t("pack.privacy")}
        </span>
      </div>

      <div className="space-y-5 p-5">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-sm font-semibold text-fg-muted">
              {t("pack.diagnosis")}
            </h3>
            {pack.editedBy && (
              <span className="text-xs text-fg-muted">
                {t("pack.original")}
              </span>
            )}
            <AiTag confidence={verdict.confidence} />
            <ConfidenceMeter value={verdict.confidence} />
          </div>
          <div className="space-y-1.5">
            <p className="text-lg font-semibold text-balance wrap-anywhere">
              {l(verdict.title)}
            </p>
            <p className="max-w-3xl text-base wrap-anywhere text-fg-muted">
              {l(verdict.description)}
            </p>
          </div>
          {low && (
            <div
              role="note"
              className="flex gap-2.5 rounded-md border border-warning-line bg-warning-soft px-3 py-2.5 text-sm text-warning-fg"
            >
              <TriangleAlert
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
              />
              <p>
                <span className="font-semibold">{t("pack.lowTitle")}.</span>{" "}
                {t("pack.lowBody")}
              </p>
            </div>
          )}
          <dl className="flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-line pt-3">
            {pack.approval && (
              <Fact label={t("pack.approvedBy")}>
                <HumanStamp by={pack.approval.by} at={pack.approval.at} />
              </Fact>
            )}
            <Fact label={t("pack.customers")}>
              <span className="inline-flex items-center gap-1.5 text-base font-semibold">
                <Users aria-hidden="true" className="size-4 text-fg-subtle" />
                <span className="tabular">
                  {formatNumber(pack.customerCount, locale)}
                </span>
              </span>
            </Fact>
          </dl>
          {pack.editedBy && (
            <p className="text-sm text-fg-muted">
              {t("pack.editedBy", {
                name: people[pack.editedBy]
                  ? l(people[pack.editedBy].name)
                  : pack.editedBy,
              })}
            </p>
          )}
        </div>

        {pack.peers && (
          <div
            role="group"
            aria-labelledby="pack-peers"
            className="space-y-2 rounded-md bg-sunk px-4 py-3"
          >
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3
                id="pack-peers"
                className="text-sm font-semibold text-fg-muted"
              >
                {t("pack.peers")}
              </h3>
              <p className="text-sm text-fg-muted">{l(pack.peers.label)}</p>
            </div>
            <dl className="flex flex-wrap gap-x-10 gap-y-2">
              {(
                [
                  ["peersOwn", pack.peers.own, "text-danger-fg"],
                  ["peersOthers", pack.peers.others, "text-fg"],
                ] as const
              ).map(([key, tally, tone]) => (
                <div key={key} className="flex items-baseline gap-2">
                  <dt className="text-sm text-fg-muted">{t(`pack.${key}`)}</dt>
                  <dd className={`tabular text-base font-semibold ${tone}`}>
                    {t("pack.peersCount", {
                      ok: formatNumber(tally.ok, locale),
                      total: formatNumber(tally.total, locale),
                    })}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="text-xs text-fg-subtle">{t("pack.peersNote")}</p>
          </div>
        )}

        <Block
          title={t("pack.trace")}
          aside={
            <span className="font-mono text-xs text-fg-subtle" dir="ltr">
              {evidence.traceId}
            </span>
          }
        >
          <TraceWaterfall spans={evidence.trace} />
        </Block>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_15rem]">
          <Block title={t("pack.logs")}>
            <LogLines lines={evidence.logs} />
          </Block>
          <Block title={t("pack.metric")}>
            <Sparkline series={evidence.metric} />
          </Block>
        </div>
      </div>
    </section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Block({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-fg-muted">{title}</h3>
        {aside}
      </div>
      {children}
    </div>
  );
}
