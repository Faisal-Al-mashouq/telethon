"use client";

import { Headset, Mic, MicOff, PhoneOff } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatTimer } from "@/lib/format";
import { useNow } from "@/store/clock";
import {
  PACE,
  startCall,
  type CallContext,
  type CallHandle,
  type Speaker,
  type TranscriptLine,
} from "./voice";

type Phase = "connecting" | "live" | "ended";
type CallResult = { completed: boolean; statement: string };

const BARS = [0.45, 0.8, 1, 0.7, 0.5];

/** Five bars that move while someone speaks. Still, at a resting height, under reduced motion. */
function SpeakingBars({ speaker }: { speaker: Speaker | null }) {
  const reduce = useReducedMotion();
  const active = speaker !== null;
  return (
    <span aria-hidden className="flex h-8 items-center gap-1">
      {BARS.map((peak, i) => (
        <motion.span
          key={i}
          className={cn(
            "h-full w-1 origin-center rounded-full",
            speaker === "customer" ? "bg-ink-fg" : "bg-accent-line",
            !active && "bg-ink-line",
          )}
          initial={false}
          animate={
            active && !reduce
              ? { scaleY: [0.2, peak, 0.35, peak * 0.8, 0.2] }
              : { scaleY: active ? peak * 0.7 : 0.2 }
          }
          transition={
            active && !reduce
              ? {
                  duration: 0.9,
                  repeat: Infinity,
                  delay: i * 0.08,
                  ease: "easeInOut",
                }
              : { duration: reduce ? 0 : 0.2 }
          }
        />
      ))}
    </span>
  );
}

/** The voice channel: a live (mock) call with a running transcript, mute and hang-up. */
export function CallView({
  context,
  onEnd,
  onBack,
  pace = PACE,
}: {
  context: CallContext;
  onEnd: (result: CallResult) => void;
  onBack: () => void;
  pace?: typeof PACE;
}) {
  const t = useT("chat");
  const headingId = useId();
  const now = useNow();
  const [phase, setPhase] = useState<Phase>("connecting");
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [speaker, setSpeaker] = useState<Speaker | null>(null);
  const [muted, setMuted] = useState(false);
  const [startedAt, setStartedAt] = useState<number>();
  const [endedAt, setEndedAt] = useState<number>();
  const handle = useRef<CallHandle>(null);
  const onEndRef = useRef(onEnd);
  const log = useRef<HTMLOListElement>(null);

  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

  const { locale, mode, orderLabel, status } = context;
  useEffect(() => {
    // Unmounting hangs up quietly: leaving the view is not the caller ending the call.
    let unmounted = false;
    const call = startCall(
      { locale, mode, orderLabel, status },
      {
        onConnected: () => {
          setStartedAt(Date.now());
          setPhase("live");
        },
        onLine: (line) =>
          setLines((all) => {
            const i = all.findIndex((l) => l.id === line.id);
            if (i === -1) return [...all, line];
            const next = [...all];
            next[i] = line;
            return next;
          }),
        onSpeaking: setSpeaker,
        onEnd: (result) => {
          if (unmounted) return;
          setPhase("ended");
          setEndedAt(Date.now());
          onEndRef.current(result);
        },
      },
      pace,
    );
    handle.current = call;
    return () => {
      unmounted = true;
      call.hangUp();
    };
  }, [locale, mode, orderLabel, status, pace]);

  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    handle.current?.setMuted(next);
  };

  const elapsed =
    startedAt === undefined ? 0 : Math.max(0, (endedAt ?? now) - startedAt);
  const speaking =
    phase === "ended"
      ? t("voice.ended")
      : muted
        ? t("voice.muted")
        : phase === "connecting"
          ? t("voice.connecting")
          : t(`voice.speaking.${speaker ?? "idle"}`);

  return (
    <section
      aria-labelledby={headingId}
      data-surface="ink"
      className="flex min-h-0 flex-1 flex-col bg-ink text-ink-fg"
    >
      <div className="flex shrink-0 flex-col items-center gap-2 px-4 pt-6 pb-4 text-center">
        <h2 id={headingId} className="sr-only">
          {t("voice.title")}
        </h2>
        <span
          aria-hidden
          className="relative grid size-16 place-items-center rounded-full bg-ink-raised text-accent-line ring-4 ring-ink-raised"
        >
          {/* The speaking ring sits on its own layer and fades, so nothing repaints per frame. */}
          <span
            data-speaking-ring
            className={cn(
              "absolute inset-0 rounded-full ring-4 ring-accent/40 transition-opacity duration-300",
              speaker === "l0" ? "opacity-100" : "opacity-0",
            )}
          />
          <Headset className="size-8" strokeWidth={1.5} />
        </span>
        <p className="text-md font-semibold">{t("header.name")}</p>
        <div className="flex items-center gap-3 text-sm text-ink-fg-muted">
          {startedAt !== undefined && (
            <span
              role="timer"
              aria-label={t("voice.title")}
              dir="ltr"
              className="tabular font-medium text-ink-fg"
            >
              {formatTimer(elapsed)}
            </span>
          )}
          <SpeakingBars speaker={phase === "live" ? speaker : null} />
          <span>{speaking}</span>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col border-t border-ink-line">
        <h3 className="px-4 pt-3 pb-1 text-xs font-semibold tracking-wide text-ink-fg-muted uppercase">
          {t("voice.transcript")}
        </h3>
        <ol
          ref={log}
          role="log"
          aria-live="polite"
          aria-label={t("voice.transcript")}
          className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-4"
        >
          {lines.map((line) => (
            <li key={line.id} lang={locale}>
              <p
                className={cn(
                  "text-xs font-medium",
                  line.speaker === "l0"
                    ? "text-accent-line"
                    : "text-ink-fg-muted",
                )}
              >
                {line.speaker === "l0" ? t("log.assistant") : t("log.you")}
              </p>
              <p className={cn("text-md", !line.final && "text-ink-fg-muted")}>
                {line.text}
              </p>
            </li>
          ))}
        </ol>
      </div>

      <div className="shrink-0 border-t border-ink-line px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {phase === "ended" ? (
          <div className="flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-11 w-full items-center justify-center rounded-md bg-accent px-4 text-md font-medium text-on-accent hover:bg-accent-hover"
            >
              {t("voice.back")}
            </button>
          </div>
        ) : (
          <div className="flex items-start justify-center gap-10">
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                aria-pressed={muted}
                onClick={toggleMute}
                className={cn(
                  "grid size-14 place-items-center rounded-full transition-[background-color,transform] duration-150 active:scale-[0.96]",
                  muted
                    ? "bg-ink-fg text-ink"
                    : "bg-ink-raised text-ink-fg hover:bg-ink-line",
                )}
              >
                {muted ? (
                  <MicOff aria-hidden className="size-6" />
                ) : (
                  <Mic aria-hidden className="size-6" />
                )}
                <span className="sr-only">{t("voice.mute")}</span>
              </button>
              <span aria-hidden className="text-xs text-ink-fg-muted">
                {t("voice.mute")}
              </span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={() => handle.current?.hangUp()}
                className="grid size-14 place-items-center rounded-full bg-danger text-white transition-[background-color,transform] duration-150 hover:bg-danger-fg active:scale-[0.96]"
              >
                <PhoneOff aria-hidden className="size-6" />
                <span className="sr-only">{t("voice.end")}</span>
              </button>
              <span aria-hidden className="text-xs text-ink-fg-muted">
                {t("voice.end")}
              </span>
            </div>
          </div>
        )}
        <p className="mt-3 text-center text-xs text-ink-fg-muted">
          {t("voice.demo")}
        </p>
      </div>
    </section>
  );
}
