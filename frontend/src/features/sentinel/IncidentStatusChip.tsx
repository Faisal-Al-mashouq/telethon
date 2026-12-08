"use client";

import { Chip, type Tone } from "@/components/ui/Chip";
import { useT } from "@/i18n/I18nProvider";
import type { IncidentStatus, Remediation } from "./types";

const tones: Record<IncidentStatus, Tone> = {
  open: "warning",
  mitigating: "accent",
  resolved: "success",
};

/**
 * The incident's status. An incident whose fixes are all out but some customers went to a person
 * stays `mitigating` on the backend (DESIGN §6.1); it reads "Fixed · 3 with a person" here so it
 * doesn't contradict the Fix panel's "Done".
 */
export function IncidentStatusChip({
  status,
  remediation,
}: {
  status: IncidentStatus;
  remediation?: Remediation;
}) {
  const t = useT("sentinel");
  if (status === "mitigating" && remediation?.state === "done") {
    return (
      <Chip tone="success" dot>
        {t("status.incident.fixedWithPeople", {
          count: remediation.escalated,
        })}
      </Chip>
    );
  }
  return (
    <Chip tone={tones[status]} dot>
      {t(`status.incident.${status}`)}
    </Chip>
  );
}
