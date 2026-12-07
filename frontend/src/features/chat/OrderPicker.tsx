"use client";

import { Check } from "lucide-react";
import { AiTag } from "@/components/domain/AiTag";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import type { Order } from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import type { OrderRanking } from "./conversation";

/** The customer's recent orders as plain-language cards. Order IDs never appear. */
export function OrderPicker({
  ranking,
  onPick,
}: {
  ranking: OrderRanking;
  onPick: (order: Order) => void;
}) {
  const t = useT("chat");
  const l = useL();
  const { locale } = useLocale();

  return (
    <ul aria-label={t("orders.label")} className="flex flex-col gap-2">
      {ranking.shown.map(({ order, matched }) => {
        const best = ranking.best?.order.id === order.id;
        const label = l(order.plainLabel);
        return (
          <li
            key={order.id}
            className={cn(
              "rounded-lg border bg-surface p-3 shadow-e1",
              best
                ? "border-accent-line ring-1 ring-accent-line"
                : "border-line",
            )}
          >
            {best && (
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <Chip tone="accent" dot>
                  {t("orders.best")}
                </Chip>
                <AiTag confidence={ranking.confidence} />
              </div>
            )}
            <p className="text-md font-semibold">{label}</p>
            <p className="text-sm text-fg-muted">{l(order.product)}</p>
            <p className="text-sm text-fg-muted">{l(order.plainDetail)}</p>
            {best && matched.length > 0 && (
              <p className="mt-1.5 text-sm text-accent-fg">
                {t("orders.reason", {
                  words: matched.join(locale === "ar" ? "، " : ", "),
                })}
              </p>
            )}
            <Button
              variant={best ? "primary" : "secondary"}
              aria-label={t("orders.pickLabel", { order: label })}
              onClick={() => onPick(order)}
              className="mt-3 h-11 w-full text-md"
            >
              <Check aria-hidden />
              {t("orders.pick")}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
