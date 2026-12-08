"use client";

import { useReducedMotion } from "motion/react";
import { useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { autoPress } from "./autoPlay";
import { stageCaption, type Translate } from "./captions";
import { type RelayProgress, useRelayDriver } from "./relayDriver";
import { useSentinelDriver } from "./sentinelDriver";
import { StageFrame } from "./StageFrame";
import {
  initialStage,
  revealElapsed,
  revealing,
  stageReducer,
} from "./stageMachine";
import { pacedPartner } from "./stagedRelay";
import { StageCaptionBar, StageTopBar } from "./StageNav";
import { LAST_STEP, STEPS, stepNeeds } from "./steps";
import { useStageClock } from "./useStageClock";
import { useStageKeys } from "./useStageKeys";
import { ApproveStep } from "./views/ApproveStep";
import { ChatStep } from "./views/ChatStep";
import { DetectStep } from "./views/DetectStep";
import { FixStep } from "./views/FixStep";
import { GuardrailStep } from "./views/GuardrailStep";
import { InvestigateStep } from "./views/InvestigateStep";
import { PartnerFixStep } from "./views/PartnerFixStep";
import { ScaleStep } from "./views/ScaleStep";
import { TitleStep } from "./views/TitleStep";

/** Where this tab's run stands, so a reload picks it up instead of resetting mid-pitch. */
export const SESSION_KEY = "caserelay.stage";
/** A run prepared longer ago than this is stale: a reload prepares a fresh one. */
export const RESUME_WITHIN_MS = 60 * 60 * 1000;
/** The guardrail's button shows pressed this long before the fix frame comes up. */
export const PRESS_MS = 450;

interface SavedRun {
  preparedAt: number;
  step: number;
  build: number;
  /** The relay's one-off actions already taken: a reload must not take them again. */
  relay?: RelayProgress;
}

export function readSavedRun(now: number): SavedRun | undefined {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return undefined;
    const run = JSON.parse(raw) as Partial<SavedRun>;
    if (
      typeof run.preparedAt !== "number" ||
      typeof run.step !== "number" ||
      now - run.preparedAt > RESUME_WITHIN_MS
    )
      return undefined;
    return {
      preparedAt: run.preparedAt,
      step: Math.min(LAST_STEP, Math.max(0, Math.trunc(run.step))),
      build: typeof run.build === "number" ? run.build : 0,
      relay: {
        spawned: run.relay?.spawned === true,
        approved: run.relay?.approved === true,
      },
    };
  } catch {
    return undefined;
  }
}

function saveRun(run: SavedRun) {
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(run));
  } catch {
    // Private mode or storage full: a reload then prepares a new run, nothing worse.
  }
}

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen?.();
  else void document.documentElement.requestFullscreen?.().catch(() => {});
}

/**
 * The demo stage (DEMO-FLOW.md §2): nine frames on a 1920 × 1080 artboard, driven by the clicker.
 * Each lane (Sentinel, the relay) runs live against the backend or, if anything fails, on its
 * staged timeline for the rest of the run; the frames only read the lanes' view models.
 */
export function DemoStage() {
  const t = useT("demo");
  const { locale } = useLocale();
  const motion = !useReducedMotion();
  const spawnOn = useSearchParams().get("spawn") !== "0";
  const [stage, dispatch] = useReducer(stageReducer, 0, initialStage);
  const [pressed, setPressed] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const lastAutoPress = useRef(0);
  const preparedAt = useRef<number | undefined>(undefined);
  const pressTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const approveAsked = useRef(false);
  const now = useStageClock(!stage.settled && STEPS[stage.step].revealMs > 0);
  const sentinel = useSentinelDriver({ now });
  const relay = useRelayDriver({ now });
  const reveal = revealElapsed(stage, now);
  const id = STEPS[stage.step].id;
  // Frame 7 plays Nova's fix at the stage's pace (≤ 6 s); the live agent finishes behind it.
  const relayView =
    id === "partner"
      ? pacedPartner(relay.view, motion ? reveal : Infinity, stage.startedAt)
      : relay.view;

  const prepareRun = useRef(0);
  const prepare = useCallback(async () => {
    const run = ++prepareRun.current;
    clearTimeout(pressTimer.current);
    setPressed(false);
    approveAsked.current = false;
    setResetting(true);
    setAutoPlay(false);
    dispatch({ type: "reset", now: Date.now() });
    await Promise.all([sentinel.prepare(), relay.prepare()]);
    // A newer reset (R R pressed again) owns the stage now: let it finish instead.
    if (run !== prepareRun.current) return;
    preparedAt.current = Date.now();
    saveRun({ preparedAt: preparedAt.current, step: 0, build: 0 });
    setResetting(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the drivers' actions are stable
  }, [sentinel.prepare, relay.prepare]);

  // First load: pick up this tab's run after a reload, or prepare one. (Deferred a tick, so a
  // development double mount cancels the first instead of preparing twice.)
  useEffect(() => {
    const timer = setTimeout(() => {
      const saved = readSavedRun(Date.now());
      if (!saved) {
        void prepare();
        return;
      }
      preparedAt.current = saved.preparedAt;
      relay.resume(saved.preparedAt, saved.relay);
      const at = Date.now();
      dispatch({ type: "jump", step: saved.step, now: at });
      if (saved.build > 0)
        dispatch({ type: "build", build: saved.build, now: at });
      dispatch({ type: "settle" });
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on mount
  }, []);

  useEffect(() => () => clearTimeout(pressTimer.current), []);

  useEffect(() => {
    if (preparedAt.current === undefined) return;
    saveRun({
      preparedAt: preparedAt.current,
      step: stage.step,
      build: stage.build,
      relay: relay.progress,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the flags, not the object
  }, [
    stage.step,
    stage.build,
    relay.progress.spawned,
    relay.progress.approved,
  ]);

  // Entering a frame by any route brings the lanes as far as it needs (each action idempotent).
  useEffect(() => {
    if (resetting) return;
    const needs = stepNeeds(stage.step);
    if (needs.injected) sentinel.ensureInjected();
    if (needs.sentinelApproved) sentinel.ensureApproved();
    if (needs.spawned && spawnOn) relay.ensureSpawned();
    if (needs.relayApproved) relay.approve();
    if (stage.settled) {
      sentinel.settle();
      relay.settle();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the drivers' actions are stable
  }, [stage.step, stage.settled, resetting, spawnOn]);

  const approved = () =>
    approveAsked.current || relay.view.approval.state === "approved";
  const onNext = () => {
    const at = Date.now();
    if (revealing(stage, at)) {
      dispatch({ type: "next", now: at });
      return;
    }
    if (id === "guardrail") {
      if (pressed) return;
      sentinel.ensureApproved();
      setPressed(true);
      pressTimer.current = setTimeout(() => {
        setPressed(false);
        dispatch({ type: "next", now: Date.now() });
      }, PRESS_MS);
      return;
    }
    // The first Next on the L2 frame is the approval (like A A); the next one moves on.
    if (id === "approve" && !approved()) {
      approveAsked.current = true;
      relay.approve();
      return;
    }
    dispatch({ type: "next", now: at });
  };
  const onBack = () => {
    clearTimeout(pressTimer.current);
    setPressed(false);
    dispatch({ type: "back", now: Date.now() });
  };

  // Auto-play (P): presses Next itself at the target pace, approving on the L2 frame.
  useEffect(() => {
    if (!autoPlay || stage.blank || resetting) return;
    const at = Date.now();
    if (
      autoPress(
        stage.step,
        at - stage.startedAt,
        at - lastAutoPress.current,
        approved(),
      )
    ) {
      lastAutoPress.current = at;
      onNext();
    }
  });

  const armed = useStageKeys({
    blank: stage.blank,
    approveEnabled: id === "approve",
    sizesEnabled: id === "scale",
    autoPlay,
    onAutoPlay: () => setAutoPlay((on) => !on),
    onTakeBack: () => setAutoPlay(false),
    onNext,
    onBack,
    onJump: (step) => {
      // A guardrail press still in flight would otherwise move one frame past the jump.
      clearTimeout(pressTimer.current);
      setPressed(false);
      dispatch({ type: "jump", step, now: Date.now() });
    },
    onSize: (build) => dispatch({ type: "build", build, now: Date.now() }),
    onBlank: (on) => dispatch({ type: "blank", on }),
    onFullscreen: toggleFullscreen,
    onReset: () => void prepare(),
    // A A approves; once approved it moves on, like Next.
    onApprove: () => {
      if (approved()) {
        onNext();
        return;
      }
      approveAsked.current = true;
      relay.approve();
    },
  });

  const ready =
    !resetting &&
    (sentinel.lane.mode === "staged" || sentinel.connected) &&
    (relay.lane.mode === "staged" || relay.view.caseId !== undefined);
  const { caption, number } = stageCaption(t as Translate, {
    step: stage.step,
    sizeIndex: stage.build,
    sentinel: sentinel.view,
    relay: relayView,
    locale,
  });
  // Next does nothing on the money frame once its figures have landed.
  const atEnd = stage.step === LAST_STEP && !revealing(stage, now);

  let frame: ReactNode;
  switch (id) {
    case "watching":
      frame = (
        <TitleStep sentinel={sentinel.view} reveal={reveal} motion={motion} />
      );
      break;
    case "detect":
      frame = (
        <DetectStep
          incident={sentinel.view.incident}
          reveal={reveal}
          motion={motion}
        />
      );
      break;
    case "guardrail":
      frame = (
        <GuardrailStep incident={sentinel.view.incident} pressed={pressed} />
      );
      break;
    case "fix":
      frame = (
        <FixStep
          sentinel={sentinel.view}
          reveal={reveal}
          motion={motion}
          now={now}
        />
      );
      break;
    case "chat":
      frame = <ChatStep reveal={motion ? reveal : Infinity} />;
      break;
    case "investigate":
      frame = (
        <InvestigateStep
          relay={relay.view}
          reveal={motion ? reveal : Infinity}
        />
      );
      break;
    case "approve":
      frame = (
        <ApproveStep
          relay={relay.view}
          armed={armed === "a"}
          queued={relay.approvalQueued}
        />
      );
      break;
    case "partner":
      frame = <PartnerFixStep relay={relayView} now={now} />;
      break;
    case "scale":
      frame = (
        <ScaleStep
          sizeIndex={stage.build}
          reveal={reveal}
          motion={motion}
          verified={sentinel.view.incident?.remediation.verified ?? 309}
          affected={sentinel.view.incident?.count ?? 312}
          onPick={(build) =>
            dispatch({ type: "build", build, now: Date.now() })
          }
        />
      );
      break;
  }

  return (
    <StageFrame label={t("label")}>
      <div
        data-step={id}
        data-blank={stage.blank}
        data-autoplay={autoPlay}
        className="grid h-full grid-rows-[96px_816px_168px]"
      >
        <StageTopBar
          step={stage.step}
          lanes={{ sentinel: sentinel.lane, relay: relay.lane }}
          ready={ready}
          armed={armed}
          resetting={resetting}
          autoPlay={autoPlay}
        />
        <main
          key={id}
          className="grid min-h-0 grid-cols-[1240px_600px] px-10 motion-safe:animate-enter"
        >
          {frame}
        </main>
        <StageCaptionBar
          caption={caption}
          number={number}
          canBack={stage.step > 0}
          canNext={!atEnd}
          onBack={() => {
            setAutoPlay(false);
            onBack();
          }}
          onNext={() => {
            setAutoPlay(false);
            onNext();
          }}
        />
      </div>
      {stage.blank && (
        <div data-blanked className="absolute inset-0 z-10 bg-canvas">
          <p className="sr-only" role="status">
            {t("blanked")}
          </p>
        </div>
      )}
    </StageFrame>
  );
}
