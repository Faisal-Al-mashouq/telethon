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
  grew: grewFromParent,
}: {
  count: number;
  /** The incident or case being watched; moving to another one never flashes. */
  scope: string;
  /** From a parent that watched the count before this chip mounted (a case joining an incident). */
  grew?: boolean;
}) {
  const tc = useT("common");
  const grewHere = useChangedWhileWatching(count, scope);
  const grew = grewFromParent ?? grewHere;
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
