"use client";

import { Clock, MessageSquareText } from "lucide-react";
import type { ReactNode } from "react";
import { Chip } from "@/components/ui/Chip";
import type { Locale } from "@/data/types";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { dirOf } from "@/i18n/config";
import { formatClock } from "@/lib/format";
import { isolate } from "./format";
import { smsSize } from "./sms";
import type { NotificationPreview as Preview, Remediation } from "./types";

type Kind = "fixed" | "fixing";

/** The exact words customers get, English and Arabic side by side, and how many got each. */
export function NotificationPreview({
  notifications,
  remediation,
}: {
  notifications: Preview;
  remediation: Remediation;
}) {
  const t = useT("sentinel");
  return (
    <section
      aria-labelledby="sentinel-messages"
      className="rounded-lg border border-line bg-surface p-5 shadow-e1"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 id="sentinel-messages" className="text-md font-semibold">
          {t("notifications.title")}
        </h3>
        <p className="text-sm text-fg-muted">{t("notifications.intro")}</p>
      </div>
      <div className="mt-4 space-y-5">
        <Message
          kind="fixed"
          icon={<MessageSquareText />}
          notifications={notifications}
          remediation={remediation}
        />
        <Message
          kind="fixing"
          icon={<Clock />}
          notifications={notifications}
          remediation={remediation}
        />
      </div>
    </section>
  );
}

function Message({
  kind,
  icon,
  notifications,
  remediation,
}: {
  kind: Kind;
  icon: ReactNode;
  notifications: Preview;
  remediation: Remediation;
}) {
  const t = useT("sentinel");
  const { locale } = useLocale();
  const sent = notifications.sent[kind];
  const order: Locale[] = locale === "ar" ? ["ar", "en"] : ["en", "ar"];
  const label = t(`notifications.${kind}`);
  const notNeeded =
    kind === "fixing" &&
    sent === 0 &&
    remediation.state === "done" &&
    remediation.escalated === 0;

  let status: ReactNode;
  if (sent > 0) {
    status = (
      <span className="inline-flex items-center gap-2">
        <Chip tone="success" dot>
          {t("notifications.sentTo", { count: sent })}
        </Chip>
        {notifications.lastSentAt != null && (
          <time
            className="tabular text-xs text-fg-subtle"
            dateTime={new Date(notifications.lastSentAt).toISOString()}
          >
            {formatClock(notifications.lastSentAt, locale)}
          </time>
        )}
      </span>
    );
  } else if (notNeeded) {
    status = <Chip tone="neutral">{t("notifications.notNeeded")}</Chip>;
  } else {
    status = (
      <Chip tone="warning" dot>
        {t("notifications.preview")}
      </Chip>
    );
  }

  // Before anything goes out, each language shows everyone affected. Once a message has gone
  // out, it shows who got that one, so the split adds up to "Sent to". A message nobody got
  // while the other went out shows the language alone.
  const nothingSent =
    notifications.sent.fixed + notifications.sent.fixing === 0;
  const caption = (lang: Locale): string => {
    const name = t(`notifications.lang.${lang}`);
    if (sent > 0)
      return `${name} · ${t("notifications.langCount", { count: notifications.sentByLanguage[kind][lang] ?? 0 })}`;
    if (nothingSent)
      return `${name} · ${t("notifications.langAffected", { count: notifications.byLanguage[lang] ?? 0 })}`;
    return name;
  };

  return (
    <div role="group" aria-label={label}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-base font-semibold [&_svg]:size-4 [&_svg]:text-fg-muted">
          {icon}
          {label}
        </h4>
        {status}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-3">
        {order.map((lang) => (
          <figure
            key={lang}
            data-sent={sent > 0 || undefined}
            className="flex flex-col rounded-md border border-line bg-sunk p-3 data-[sent]:bg-surface"
          >
            <figcaption className="text-xs font-medium text-fg-muted">
              {caption(lang)}
            </figcaption>
            {notifications.sender && (
              <div className="tabular mt-0.5 text-[11px] text-fg-subtle">
                {t("notifications.header", {
                  sender: isolate(notifications.sender),
                  parts: t("notifications.parts", {
                    count: smsSize(notifications[kind][lang]).parts,
                  }),
                  lang: isolate(lang.toUpperCase()),
                })}
              </div>
            )}
            <p
              lang={lang}
              dir={dirOf(lang)}
              className="mt-2 text-base text-pretty text-fg"
            >
              {notifications[kind][lang]}
            </p>
          </figure>
        ))}
      </div>
    </div>
  );
}
