"use client";

import { aggregators } from "@/data/fixtures";
import type { OwnerKind } from "@/data/types";
import { useL, useT } from "@/i18n/I18nProvider";
import { Chip, type ChipProps } from "../ui/Chip";

export function OwnerChip({
  owner,
  aggregatorId,
  size,
  quiet,
  className,
}: {
  owner: OwnerKind;
  aggregatorId?: string;
  size?: ChipProps["size"];
  /** A plain dot and name, for list rows. */
  quiet?: boolean;
  className?: string;
}) {
  const t = useT("common");
  const l = useL();
  if (owner === "unknown") {
    return (
      <Chip tone="warning" dot size={size} plain={quiet} className={className}>
        {t("ai.unknownOwner")}
      </Chip>
    );
  }
  if (owner === "soob") {
    return (
      <Chip tone="accent" dot size={size} plain={quiet} className={className}>
        {t("owner.soob")}
      </Chip>
    );
  }
  if (owner === "customer") {
    return (
      <Chip tone="neutral" dot size={size} plain={quiet} className={className}>
        {t("owner.customer")}
      </Chip>
    );
  }
  const aggregator = aggregatorId ? aggregators[aggregatorId] : undefined;
  return (
    <Chip tone="agg" dot size={size} plain={quiet} className={className}>
      {aggregator ? l(aggregator.name) : t("owner.aggregator")}
    </Chip>
  );
}
