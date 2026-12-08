"use client";

import { PhoneFrame } from "@/components/app/PhoneFrame";
import { formatSar } from "@/features/sentinel/format";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { riyadhTime } from "@/components/app/PhoneFrame";
import { stageLatency } from "../format";
import type { SentinelView } from "../stagedSentinel";
import { DotGrid } from "./DotGrid";
import { Eyebrow, LiveRegion, SideRegion } from "./StagePanel";
import { SmsBanner } from "./SmsBanner";

function Tile({
  label,
  value,
  hint,
  tone,
  long,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "success";
  /** A long value (money with its unit) a size down, so it stays inside the tile on one line. */
  long?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-[20px] bg-surface p-5 shadow-e1">
      <span className="text-[22px] leading-tight text-fg-muted">{label}</span>
      <span
        className={cn(
          "tabular leading-none font-semibold whitespace-nowrap",
          long ? "text-[44px]" : "text-[52px]",
          tone === "success" && "text-success-fg",
        )}
      >
        {value}
      </span>
      {hint && (
        <span className="text-[22px] leading-tight text-fg-muted">{hint}</span>
      )}
    </div>
  );
}

/**
 * Frame 3: the fix at scale. The same 312 dots turn green as each download is verified, 3 go
 * amber to a person, and today's tiles land on 312 · 0 · 0 · 309 · SAR 2,036. The side column is
 * the SMS a fixed customer gets, and how many got it in which language.
 */
export function FixStep({
  sentinel,
  reveal,
  motion,
  now,
}: {
  sentinel: SentinelView;
  reveal: number;
  motion: boolean;
  now: number;
}) {
  const t = useT("demo");
  const { locale } = useLocale();
  const num = (n: number) => formatNumber(n, locale);
  const incident = sentinel.incident;
  const r = incident?.remediation;
  const verified = r?.verified ?? 0;
  const escalated = r?.escalated ?? 0;
  const count = incident?.count ?? 0;
  const fixing = Math.max(0, count - verified - escalated);
  const tiles = sentinel.tiles;
  const sent = incident?.sentByLanguage ?? { ar: 0, en: 0 };

  return (
    <>
      <LiveRegion className="gap-7">
        <div className="flex items-start gap-10">
          <DotGrid
            failing={count}
            verified={verified}
            toPerson={escalated}
            reveal={Infinity}
            motion={motion}
            label={t("steps.fix.number", { verified: num(verified) })}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-6">
            <div className="flex flex-col gap-2">
              <span className="tabular text-[128px] leading-none font-semibold text-success-fg">
                {num(verified)}
              </span>
              <span className="text-[28px] text-fg-muted">
                {t("steps.fix.verified")}
              </span>
            </div>
            <ul className="flex flex-col gap-2 text-[26px]">
              <li className="flex items-center gap-3">
                <span aria-hidden className="size-4 rounded-full bg-danger" />
                <span className="flex-1">{t("steps.fix.fixing")}</span>
                <span className="tabular font-semibold">{num(fixing)}</span>
              </li>
              <li className="flex items-center gap-3">
                <span aria-hidden className="size-4 rounded-full bg-warning" />
                <span className="flex-1">{t("steps.fix.toPerson")}</span>
                <span className="tabular font-semibold">{num(escalated)}</span>
              </li>
            </ul>
            {incident && incident.humanQueue.length > 0 && (
              <ul className="flex flex-col gap-1" data-human-queue>
                {incident.humanQueue.slice(0, 3).map((line) => (
                  <li
                    key={line}
                    dir="ltr"
                    className="tabular text-start font-mono text-[24px] text-warning-fg rtl:text-end"
                  >
                    {line}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div
          data-tiles
          className="grid grid-cols-[repeat(5,minmax(0,1fr))_minmax(0,1.6fr)] gap-4"
        >
          <Tile
            label={t("steps.fix.tiles.latency")}
            value={
              tiles.latencyMs === undefined
                ? "–"
                : stageLatency(tiles.latencyMs, locale)
            }
          />
          <Tile
            label={t("steps.fix.tiles.affected")}
            value={num(tiles.affected)}
          />
          <Tile
            label={t("steps.fix.tiles.contacts")}
            value={num(tiles.contacts)}
          />
          <Tile
            label={t("steps.fix.tiles.tickets")}
            value={num(tiles.tickets)}
          />
          <Tile
            label={t("steps.fix.tiles.avoided")}
            value={num(tiles.avoided)}
            tone="success"
          />
          <Tile
            label={t("steps.fix.tiles.value")}
            value={formatSar(tiles.valueSar, locale)}
            hint={t("steps.fix.tiles.valueHint", {
              cost: num(tiles.costPerContactSar),
            })}
            tone="success"
            long
          />
        </div>
      </LiveRegion>
      <SideRegion className="items-center gap-6">
        <PhoneFrame frameFrom="always" className="[--phone-h:680px]">
          <div className="flex flex-1 flex-col gap-6 bg-[linear-gradient(160deg,var(--color-accent-soft),var(--color-agg-soft))] px-4 pt-10">
            <p
              className="tabular text-center text-[64px] leading-none font-semibold text-fg/80"
              dir="ltr"
            >
              {now > 0 ? riyadhTime(now) : ""}
            </p>
            {incident && (
              <SmsBanner
                sender={t("steps.fix.sender")}
                when={t("steps.fix.now")}
                body={incident.sms[locale]}
                locale={locale}
                shown={verified > 0 && (reveal > 600 || !motion)}
              />
            )}
          </div>
        </PhoneFrame>
        <Eyebrow className="text-center normal-case">
          {t("steps.fix.sent", {
            count: num(sent.ar + sent.en),
            ar: num(sent.ar),
            en: num(sent.en),
          })}
        </Eyebrow>
      </SideRegion>
    </>
  );
}
