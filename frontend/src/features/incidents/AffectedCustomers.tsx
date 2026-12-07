"use client";

import { Mic, MessageSquare, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { MaskedText } from "@/components/domain/MaskedText";
import { Button } from "@/components/ui/Button";
import { Chip, type Tone } from "@/components/ui/Chip";
import { revealedBy, stageAt } from "@/data/selectors";
import type { DemoData } from "@/data/state";
import type { Incident } from "@/data/types";
import { useL, useT } from "@/i18n/I18nProvider";
import { formatPhone, maskName, maskPhone } from "@/lib/mask";
import { useDemo } from "@/store/demo";
import { incidentCases, updateStatus, type UpdateStatus } from "./select";
import { StageChip } from "./StageChip";

const updateTone: Record<UpdateStatus, Tone> = {
  pending: "neutral",
  ack: "accent",
  fixed: "success",
};

/** Rows rendered per step: a large incident has more than a thousand customers. */
const PAGE = 50;

/** Everyone hit by this incident. Personal data stays masked until a reviewer reveals it. */
export function AffectedCustomers({
  data,
  incident,
  now,
}: {
  data: DemoData;
  incident: Incident;
  now: number;
}) {
  const t = useT("incident");
  const tc = useT("common");
  const l = useL();
  const reveal = useDemo((s) => s.reveal);
  const cases = incidentCases(data, incident);
  const [limit, setLimit] = useState(PAGE);
  const shown = cases.slice(0, limit);
  const more = Math.min(PAGE, cases.length - shown.length);

  return (
    <section
      aria-labelledby="customers-heading"
      className="rounded-lg border border-line bg-surface shadow-e1"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 pt-5 pb-3">
        <div className="flex items-baseline gap-2">
          <h2 id="customers-heading" className="text-md font-semibold">
            {t("customers.heading")}
          </h2>
          <span className="tabular text-sm text-fg-muted">
            {tc("customers", { count: cases.length })}
          </span>
        </div>
        <p className="flex items-center gap-1.5 text-sm text-fg-muted">
          <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0" />
          {t("customers.masked")}
        </p>
      </div>
      <div
        tabIndex={0}
        role="region"
        aria-labelledby="customers-heading"
        className="max-h-[26rem] overflow-auto border-t border-line focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
      >
        <table
          aria-label={t("customers.label")}
          className="w-full border-separate border-spacing-0 text-sm"
        >
          <thead className="sticky top-0 z-10 bg-sunk text-xs text-fg-muted">
            <tr>
              {(
                [
                  "customer",
                  "phone",
                  "city",
                  "language",
                  "channel",
                  "stage",
                  "update",
                  "case",
                ] as const
              ).map((col) => (
                <th
                  key={col}
                  scope="col"
                  className="border-b border-line px-3 py-2 text-start font-medium whitespace-nowrap first:ps-5 last:pe-5"
                >
                  {t(`customers.col.${col}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((c) => {
              const customer = data.customers[c.customerId];
              if (!customer) return null;
              const name = l(customer.name);
              const by = revealedBy(c);
              const status = updateStatus(data, c.id);
              const ChannelIcon = c.channel === "voice" ? Mic : MessageSquare;
              return (
                <tr
                  key={c.id}
                  className="[&>td]:border-b [&>td]:border-line last:[&>td]:border-b-0"
                >
                  <td className="max-w-48 px-3 py-2 ps-5 text-fg">
                    <MaskedText
                      masked={maskName(name)}
                      value={name}
                      revealedBy={by}
                      onReveal={() => reveal(c.id)}
                    />
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-fg">
                    <MaskedText
                      masked={maskPhone(customer.phone)}
                      value={formatPhone(customer.phone)}
                      revealedBy={by}
                      ltr
                      className="tabular"
                    />
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-fg">
                    {l(customer.city)}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-fg">
                    {t(`customers.langName.${customer.language}`)}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-fg-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <ChannelIcon aria-hidden="true" className="size-3.5" />
                      {tc(`channel.${c.channel}`)}
                    </span>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <StageChip stage={stageAt(c, now)} />
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <Chip tone={updateTone[status]}>
                      {t(`customers.update.${status}`)}
                    </Chip>
                  </td>
                  <td className="px-3 py-2 pe-5 whitespace-nowrap">
                    <span dir="ltr" className="font-mono text-xs text-fg-muted">
                      {c.id}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {more > 0 && (
        <div className="border-t border-line px-5 py-2.5">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setLimit((n) => n + PAGE)}
          >
            {t("customers.showMore", { count: more })}
          </Button>
        </div>
      )}
    </section>
  );
}
