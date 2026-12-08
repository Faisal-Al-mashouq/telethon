"use client";

import { Eye, Mic, MessageSquare } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { MaskedText } from "@/components/domain/MaskedText";
import { people } from "@/data/fixtures";
import { caseGroup, revealedBy } from "@/data/selectors";
import type { DemoData } from "@/data/state";
import type { Case, ChatMessage } from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { dirOf } from "@/i18n/config";
import { formatPhone, maskFreeText, maskName, maskPhone } from "@/lib/mask";
import { useDemo } from "@/store/demo";

/**
 * What the customer wrote in the chat after it escalated this case. L0 tells them it is added to
 * the case "so the team sees it": this is where the team sees it.
 */
function addedLater(data: DemoData, kase: Case): ChatMessage[] {
  if (data.chat.caseId !== kase.id) return [];
  const passedOn = data.chat.messages.findIndex(
    (m) => m.from === "l0" && m.widget === "tracker",
  );
  if (passedOn < 0) return [];
  return data.chat.messages
    .slice(passedOn + 1)
    .filter((m) => m.from === "customer" && m.text?.trim());
}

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
  const later = addedLater(data, kase);
  const masked = (text: string) =>
    by ? text : maskFreeText(text, [customer.name.en, customer.name.ar]);

  return (
    <section aria-labelledby="customer-heading" className="space-y-4">
      <div className="flex items-center gap-3">
        <h2
          id="customer-heading"
          className="text-sm font-medium text-fg-subtle"
        >
          {t("customer.heading")}
        </h2>
        {by && (
          <span className="inline-flex items-center gap-1 text-xs text-fg-subtle">
            <Eye aria-hidden="true" className="size-3.5" />
            {tc("mask.revealedBy", {
              name: people[by] ? l(people[by].name) : by,
            })}
          </span>
        )}
        {others > 0 && (
          <p className="ms-auto flex flex-wrap items-center justify-end gap-x-2 text-xs text-fg-muted">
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
      </div>

      {/* A fixed floor for the quote, so the verdict below starts at the same place on every
          case and only moves down for a long statement. */}
      <figure className="flex min-h-[8.5rem] flex-col rounded-xl bg-sunk px-5 py-4">
        {kase.statement.text.trim() ? (
          <blockquote
            lang={kase.statement.locale}
            dir={dirOf(kase.statement.locale)}
            className="text-md leading-relaxed text-pretty break-words text-fg"
          >
            {by
              ? kase.statement.text
              : maskFreeText(kase.statement.text, [
                  customer.name.en,
                  customer.name.ar,
                ])}
          </blockquote>
        ) : (
          <p className="text-sm text-fg-subtle">{t("customer.noStatement")}</p>
        )}
        <figcaption className="mt-auto flex items-center gap-1.5 pt-2 text-xs text-fg-subtle">
          <ChannelIcon aria-hidden="true" className="size-3.5" />
          {t("customer.said")} · {tc(`channel.${kase.channel}`)}
        </figcaption>
        {later.length > 0 && (
          <div className="mt-3 border-t border-line pt-3">
            <h3 id="added-later" className="text-xs text-fg-subtle">
              {t("customer.addedLater")}
            </h3>
            <ul aria-labelledby="added-later" className="mt-1.5 space-y-1">
              {later.map((m) => (
                <li
                  key={m.id}
                  dir="auto"
                  className="text-sm text-pretty break-words text-fg"
                >
                  {masked(m.text ?? "")}
                </li>
              ))}
            </ul>
          </div>
        )}
      </figure>

      <dl className="flex flex-wrap gap-x-8 gap-y-3">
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
        {order && <Field label={t("customer.order")}>{l(order.product)}</Field>}
      </dl>
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-fg-subtle">{label}</dt>
      <dd className="mt-0.5 flex min-h-6 items-center text-sm text-fg">
        {children}
      </dd>
    </div>
  );
}
