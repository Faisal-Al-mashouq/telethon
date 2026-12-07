// Read-side rules for the aggregator portal. Pure; the portal only ever sees its own cases,
// and an evidence pack carries the diagnosis and machine evidence, never customer details.

import { aggregatorCaseClosed, aggregatorCaseList } from "@/data/selectors";
import { scenarios } from "@/data/scenarios";
import type { DemoData } from "@/data/state";
import type {
  AggregatorCase,
  Evidence,
  Localized,
  McpActivity,
  PeerComparison,
  ThreadMessage,
  Verdict,
} from "@/data/types";

/** Open cases (least time left first), then the closed ones, fixed or returned (newest first). */
export function portalCases(d: DemoData, aggregatorId: string) {
  const all = aggregatorCaseList(d, aggregatorId);
  return {
    open: all.filter((a) => !aggregatorCaseClosed(a)),
    fixed: all.filter(aggregatorCaseClosed),
  };
}

/** One case, only if it belongs to this aggregator. */
export function portalCase(
  d: DemoData,
  aggregatorId: string,
  id: string,
): AggregatorCase | undefined {
  const ac = d.aggregatorCases[id];
  return ac?.aggregatorId === aggregatorId ? ac : undefined;
}

export interface Tally {
  ok: number;
  total: number;
}

/** The owner's own orders against every other aggregator's as one total: no names, no volumes each. */
export interface PackPeers {
  label: Localized;
  own: Tally;
  others: Tally;
}

export interface EvidencePackData {
  verdict: Verdict;
  /** A Soob reviewer changed the AI's verdict before approving it. */
  editedBy?: string;
  approval?: { by: string; at: number };
  customerCount: number;
  /** The evidence without `peers`: an aggregator never sees another's numbers. */
  evidence: Evidence;
  peers?: PackPeers;
}

function packPeers(
  peers: PeerComparison | undefined,
  aggregatorId: string,
): PackPeers | undefined {
  const own = peers?.rows.find((r) => r.aggregatorId === aggregatorId);
  if (!peers || !own) return undefined;
  const others = peers.rows.filter((r) => r !== own);
  return {
    label: peers.label,
    own: { ok: own.ok, total: own.total },
    others: {
      ok: others.reduce((n, r) => n + r.ok, 0),
      total: others.reduce((n, r) => n + r.total, 0),
    },
  };
}

/** What Soob shares with the owner: verdict, approval, trace, their side's logs and the metric. */
export function evidencePack(
  d: DemoData,
  ac: AggregatorCase,
): EvidencePackData {
  const source = d.cases[ac.sourceCaseId];
  const scenario = scenarios[ac.scenarioId];
  const approved = source?.actions.find((a) => a.kind === "approved");
  const { traceId, trace, logs, metric, peers } = scenario.evidence;
  const theirServices = new Set(
    trace.filter((s) => s.side === "aggregator").map((s) => s.service),
  );
  return {
    verdict: source?.verdict ?? scenario.verdict,
    editedBy: source?.verdictEditedBy,
    approval: approved ? { by: approved.by, at: approved.at } : undefined,
    customerCount: ac.customerCount,
    evidence: {
      traceId,
      trace,
      logs: logs.filter(
        (l) => theirServices.has(l.service) || l.level !== "info",
      ),
      metric,
    },
    peers: packPeers(peers, ac.aggregatorId),
  };
}

export function fixMessage(ac: AggregatorCase): ThreadMessage | undefined {
  return ac.thread.findLast((m) => m.kind === "fix");
}

/** MCP traffic between CaseRelay and this aggregator's agent, newest first. */
export function agentActivity(
  d: DemoData,
  aggregatorId: string,
): McpActivity[] {
  return d.mcpLog
    .filter(
      (a) =>
        a.aggregatorCaseId !== undefined &&
        d.aggregatorCases[a.aggregatorCaseId]?.aggregatorId === aggregatorId,
    )
    .reverse()
    .sort((a, b) => b.at - a.at);
}

const DEMO_CHARSET =
  "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A made-up key for the demo, derived from the aggregator id so no key-like literal lives in source. */
export function demoApiKey(aggregatorId: string): string {
  let h = 2166136261;
  let out = "";
  for (let i = 0; i < 28; i++) {
    const c = aggregatorId.charCodeAt(i % aggregatorId.length) + i;
    h = Math.imul(h ^ c, 16777619) >>> 0;
    out += DEMO_CHARSET[h % DEMO_CHARSET.length];
  }
  return `crk_demo_${out}`;
}

export function maskKey(key: string): string {
  const prefix = key.startsWith("crk_demo_") ? "crk_demo_" : "";
  return `${prefix}${"•".repeat(16)}${key.slice(-4)}`;
}
