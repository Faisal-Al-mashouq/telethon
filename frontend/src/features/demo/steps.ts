// The stage's nine frames (DEMO-FLOW.md §2.4): what each one is called, how long its reveal
// runs before a Next press moves on, and what entering it asks of the two lanes.

export type StepId =
  | "watching"
  | "detect"
  | "guardrail"
  | "fix"
  | "chat"
  | "investigate"
  | "approve"
  | "partner"
  | "scale";

/** Which part of the story a frame tells; the top bar names it. */
export type StepContext = "watching" | "sentinel" | "relay" | "scale";

export interface StepDef {
  id: StepId;
  context: StepContext;
  /** Variants of the frame (only the scale frame has several: the operator sizes, keys 1-3). */
  builds: number;
  /** The variant the frame opens on, from any route in (the scale frame: the national operator). */
  entryBuild?: number;
  /**
   * How long the frame's own reveal runs (dots filling, checks ticking in, the chat replay). A Next
   * press inside it settles the frame (shows its end state) instead of moving on.
   */
  revealMs: number;
}

/** One L0 bubble every this many ms on the phone (StagePhoneChat's script). */
export const CHAT_BEAT_MS = 700;
/** One of L1's checks every this many ms. */
export const CHECK_BEAT_MS = 600;
/** Checks L1 runs on the eSIM case (backend/app/l1/seed.json, scenario 5). */
export const L1_CHECKS = 7;
/** How long a verdict or result card takes to fade in. */
export const VERDICT_FADE_MS = 500;
/** The chat replay's length: the last bubble lands at 8.5 beats, plus a moment to see it. */
export const CHAT_REPLAY_MS = Math.round(8.5 * CHAT_BEAT_MS) + 500;
/**
 * Frame 7's own pace, from the frame's start: Nova Assist picks the case up, confirms, posts the
 * fix, and Hana's second update arrives with it. The engine's agent takes ~17 s
 * (AGENT_STEP_SECONDS); the stage replays its steps at this pace whatever the live one is doing.
 */
export const PARTNER_PACE = {
  ackMs: 800,
  statusMs: 2000,
  fixMs: 3200,
} as const;

export const STEPS: readonly StepDef[] = [
  { id: "watching", context: "watching", builds: 1, revealMs: 0 },
  { id: "detect", context: "sentinel", builds: 1, revealMs: 1600 },
  { id: "guardrail", context: "sentinel", builds: 1, revealMs: 600 },
  { id: "fix", context: "sentinel", builds: 1, revealMs: 8000 },
  { id: "chat", context: "relay", builds: 1, revealMs: CHAT_REPLAY_MS },
  {
    id: "investigate",
    context: "relay",
    builds: 1,
    revealMs: L1_CHECKS * CHECK_BEAT_MS + VERDICT_FADE_MS,
  },
  { id: "approve", context: "relay", builds: 1, revealMs: 0 },
  {
    id: "partner",
    context: "relay",
    builds: 1,
    revealMs: PARTNER_PACE.fixMs + VERDICT_FADE_MS,
  },
  { id: "scale", context: "scale", builds: 3, entryBuild: 2, revealMs: 600 },
];

export const LAST_STEP = STEPS.length - 1;

/** What a frame needs done on the lanes before it can show (each one idempotent). */
export interface StepNeeds {
  /** Sentinel has the eSIM fault planted (frames 1 on). */
  injected: boolean;
  /** The 312 fix was approved (frames 3 on). */
  sentinelApproved: boolean;
  /** The 20 other customers with the same fault were added (frames 5 on). */
  spawned: boolean;
  /** L2 approved Hana's case (frames 7 on; frame 6 approves on a key press). */
  relayApproved: boolean;
}

/** Entering a frame by any route (Next or a rehearsal jump) brings the lanes this far. */
export function stepNeeds(step: number): StepNeeds {
  return {
    injected: step >= 1,
    sentinelApproved: step >= 3,
    spawned: step >= 5,
    relayApproved: step >= 7,
  };
}
