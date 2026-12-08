"use client";

import { OwnerChip } from "@/components/domain/OwnerChip";
import { Chip, type ChipProps } from "@/components/ui/Chip";
import { useT } from "@/i18n/I18nProvider";
import type { SentinelOwner } from "./types";

/** Who owns a fault Sentinel found: CaseRelay's owner chip, plus the operator's network. */
export function SentinelOwnerChip({
  owner,
  aggregatorId,
  size,
  quiet,
}: {
  owner: SentinelOwner;
  aggregatorId?: string;
  size?: ChipProps["size"];
  quiet?: boolean;
}) {
  const t = useT("sentinel");
  if (owner === "operator") {
    return (
      <Chip tone="neutral" dot size={size} plain={quiet}>
        {t("owner.operator")}
      </Chip>
    );
  }
  return (
    <OwnerChip
      owner={owner}
      aggregatorId={aggregatorId}
      size={size}
      quiet={quiet}
    />
  );
}
