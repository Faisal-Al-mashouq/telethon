import { scorecard } from "@/data/selectors";
import type { DemoData } from "@/data/state";

/** Each agent's headline numbers. Built on the scorecard's, so the two pages always agree. */
export function agentStats(d: DemoData, now: number) {
  const s = scorecard(d, now);
  const confidences = Object.values(d.cases).map((c) => c.verdict.confidence);
  return {
    l0: {
      conversations: s.l0Conversations,
      containment: s.l0Containment,
      handoffs: Math.round(s.l0Conversations * (1 - s.l0Containment)),
    },
    l1: {
      verdicts: s.l1Verdicts,
      accuracy: s.l1Accuracy,
      confidence:
        confidences.length > 0
          ? confidences.reduce((t, c) => t + c, 0) / confidences.length
          : undefined,
    },
  };
}

export type AgentStats = ReturnType<typeof agentStats>;
