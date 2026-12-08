"use client";

import { Chip, type Tone } from "@/components/ui/Chip";
import type { AggregatorCaseStatus } from "@/data/types";
import { useT } from "@/i18n/I18nProvider";

const tones: Record<AggregatorCaseStatus, Tone> = {
  new: "agg",
  acknowledged: "neutral",
  fixing: "warning",
  fixed: "success",
  returned: "warning",
};

export function AggStatusChip({
  status,
  size,
}: {
  status: AggregatorCaseStatus;
  size?: "sm" | "md";
}) {
  const t = useT("common");
  return (
    <Chip tone={tones[status]} dot size={size}>
      {t(`aggStatus.${status}`)}
    </Chip>
  );
}
