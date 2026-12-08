"use client";

import { Chip, type Tone } from "@/components/ui/Chip";
import { useT } from "@/i18n/I18nProvider";
import type { IncidentStatus } from "./types";

const tones: Record<IncidentStatus, Tone> = {
  open: "warning",
  mitigating: "accent",
  resolved: "success",
};

export function IncidentStatusChip({ status }: { status: IncidentStatus }) {
  const t = useT("sentinel");
  return (
    <Chip tone={tones[status]} dot>
      {t(`status.incident.${status}`)}
    </Chip>
  );
}
