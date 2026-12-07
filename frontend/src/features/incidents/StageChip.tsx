"use client";

import { Chip, type Tone } from "@/components/ui/Chip";
import type { CaseStage } from "@/data/types";
import { useT } from "@/i18n/I18nProvider";

const tones: Record<CaseStage, Tone> = {
  investigating: "accent",
  review: "warning",
  with_owner: "agg",
  fixed: "success",
  rejected: "danger",
};

/** Where a case or incident is on the relay, as one word. */
export function StageChip({
  stage,
  className,
}: {
  stage: CaseStage;
  className?: string;
}) {
  const tc = useT("common");
  return (
    <Chip tone={tones[stage]} dot className={className}>
      {tc(`stage.${stage}`)}
    </Chip>
  );
}
