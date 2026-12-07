"use client";

import { Chip } from "@/components/ui/Chip";
import { useT } from "@/i18n/I18nProvider";
import { useChangedWhileWatching } from "@/lib/useChangedWhileWatching";

/**
 * How many customers an incident covers. When L1 groups more cases in while someone watches, the
 * chip flashes once (colour only) so the jump from 3 to 21 doesn't pass unnoticed.
 */
export function CustomerCount({
  count,
  scope,
}: {
  count: number;
  /** The incident or case being watched; moving to another one never flashes. */
  scope: string;
}) {
  const tc = useT("common");
  const grew = useChangedWhileWatching(count, scope);
  return (
    <Chip
      // A new key per count restarts the flash each time more cases join.
      key={grew ? count : "still"}
      tone="neutral"
      className={grew ? "animate-flash" : undefined}
    >
      {tc("customers", { count })}
    </Chip>
  );
}
