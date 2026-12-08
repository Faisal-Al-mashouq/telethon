"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import type { DefectId } from "./types";
import { useSentinel } from "./useSentinel";

const RESET_ARM_MS = 3000;
const DEFECTS: { id: DefectId; owner: string }[] = [
  { id: "payment", owner: "bg-accent-line" },
  { id: "esim", owner: "bg-agg-line" },
  { id: "silent", owner: "bg-agg-line" },
  { id: "control", owner: "bg-success" },
];

const ctl =
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-ink-fg transition-[background-color,transform] duration-150 hover:bg-ink-raised active:not-disabled:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-4";

/** The Sentinel demo's presenter controls: plant each defect once, and reset. Lives in the PresenterBar. */
export function SentinelPresenterGroup() {
  const t = useT("presenter");
  const connection = useSentinel((s) => s.connection);
  const injected = useSentinel((s) => s.snapshot?.injected);
  const busy = useSentinel((s) => s.busy);
  const [armed, setArmed] = useState(false);
  const disarm = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(disarm.current), []);
  const offline = connection === "disabled" || !injected;

  const inject = async (defect: DefectId) => {
    const reply = await useSentinel.getState().inject(defect);
    if (reply)
      toast.message(t("sentinel.toast.injected", { count: reply.events }));
  };
  const reset = async () => {
    window.clearTimeout(disarm.current);
    if (!armed) {
      setArmed(true);
      disarm.current = window.setTimeout(() => setArmed(false), RESET_ARM_MS);
      return;
    }
    setArmed(false);
    if (await useSentinel.getState().reset())
      toast.message(t("sentinel.toast.reset"));
  };

  return (
    <div
      role="group"
      aria-label={t("sentinel.label")}
      className="flex items-center gap-1"
    >
      {DEFECTS.map(({ id, owner }) => (
        <button
          key={id}
          type="button"
          title={t(`sentinel.injectLabel.${id}`)}
          disabled={offline || injected?.[id] || busy[`inject:${id}`]}
          onClick={() => void inject(id)}
          className={cn(ctl, "bg-ink-raised hover:bg-ink-line")}
        >
          <span aria-hidden className={cn("size-1.5 rounded-full", owner)} />
          {t(`sentinel.inject.${id}`)}
        </button>
      ))}
      <button
        type="button"
        disabled={connection === "disabled" || busy.reset}
        onClick={() => void reset()}
        className={cn(
          ctl,
          "ms-1 text-ink-fg-muted",
          armed && "bg-danger text-white hover:bg-danger",
        )}
      >
        <RotateCcw aria-hidden strokeWidth={1.75} />
        {armed ? t("sentinel.resetConfirm") : t("sentinel.reset")}
      </button>
    </div>
  );
}
