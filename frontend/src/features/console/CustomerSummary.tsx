"use client";

import { Eye, Mic, MessageSquare } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { MaskedText } from "@/components/domain/MaskedText";
import { people } from "@/data/fixtures";
import { caseGroup, revealedBy } from "@/data/selectors";
import type { DemoData } from "@/data/state";
import type { Case } from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { dirOf } from "@/i18n/config";
import { formatPhone, maskFreeText, maskName, maskPhone } from "@/lib/mask";
import { useDemo } from "@/store/demo";

/** Who reported it, masked until a reviewer reveals them (and the reveal is logged). */
export function CustomerSummary({
  data,
  kase,
}: {
  data: DemoData;
  kase: Case;
}) {
  const t = useT("console");
  const tc = useT("common");
  const l = useL();
  const { locale } = useLocale();
  const reveal = useDemo((s) => s.reveal);
  const customer = data.customers[kase.customerId];
  const order = data.orders[kase.orderId];
  const by = revealedBy(kase);
  const others = caseGroup(data, kase).length - 1;
  if (!customer) return null;
  const name = l(customer.name);
  const ChannelIcon = kase.channel === "voice" ? Mic : MessageSquare;

  return (
    <section
      aria-labelledby="customer-heading"
      className="rounded-lg border border-line bg-surface p-5 shadow-e1"
    >
      <div className="flex items-center gap-2">
        <h2 id="customer-heading" className="text-md font-semibold">
          {t("customer.heading")}
        </h2>
        {by && (
          <span className="inline-flex items-center gap-1 text-sm text-fg-muted">
            <Eye aria-hidden="true" className="size-3.5" />
            {tc("mask.revealedBy", {
              name: people[by] ? l(people[by].name) : by,
            })}
          </span>
        )}
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 lg:grid-cols-3">
        <Field label={t("customer.name")}>
          <MaskedText
            masked={maskName(name)}
            value={name}
            revealedBy={by}
            onReveal={() => reveal(kase.id)}
            revealLabel={t("customer.revealName")}
          />
        </Field>
        <Field label={t("customer.phone")}>
          <MaskedText
            masked={maskPhone(customer.phone)}
            value={formatPhone(customer.phone)}
            revealedBy={by}
            onReveal={() => reveal(kase.id)}
            revealLabel={t("customer.revealPhone")}
            ltr
            className="tabular"
          />
        </Field>
        <Field label={t("customer.city")}>{l(customer.city)}</Field>
        <Field label={t("customer.language")}>
          {t(`customer.langName.${customer.language}`)}
        </Field>
        {order && (
          <Field label={t("customer.order")} wide>
            {l(order.product)}
          </Field>
        )}
      </dl>

      <figure className="mt-4 border-t border-line pt-4">
        <figcaption className="flex items-center gap-1.5 text-sm text-fg-muted">
          <ChannelIcon aria-hidden="true" className="size-3.5" />
          {t("customer.said")} · {tc(`channel.${kase.channel}`)}
        </figcaption>
        {kase.statement.text.trim() ? (
          <blockquote
            lang={kase.statement.locale}
            dir={dirOf(kase.statement.locale)}
            className="mt-1.5 border-s-2 border-line-strong ps-3 text-md text-pretty break-words text-fg"
          >
            {by
              ? kase.statement.text
              : maskFreeText(kase.statement.text, [
                  customer.name.en,
                  customer.name.ar,
                ])}
          </blockquote>
        ) : (
          <p className="mt-1.5 text-sm text-fg-subtle">
            {t("customer.noStatement")}
          </p>
        )}
        {others > 0 && (
          <p className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-fg-muted">
            <span>{t("customer.others", { count: others })}</span>
            {kase.incidentId && (
              <Link
                href={`/${locale}/incidents/${kase.incidentId}`}
                className="font-medium text-accent-fg hover:underline"
              >
                {t("customer.viewIncident")}
              </Link>
            )}
          </p>
        )}
      </figure>
    </section>
  );
}

function Field({
  label,
  wide,
  children,
}: {
  label: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={wide ? "col-span-2 min-w-0" : "min-w-0"}>
      <dt className="text-xs text-fg-subtle">{label}</dt>
      <dd className="flex min-h-6 items-center text-base text-fg">
        {children}
      </dd>
    </div>
  );
}
