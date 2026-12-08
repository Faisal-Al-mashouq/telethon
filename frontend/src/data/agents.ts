import type { Localized } from "./types";

// The L0 and L1 agents' knowledge, tools and settings. Mocked: a real backend would serve the same
// shapes (say GET /agents and GET/PUT /agents/{id}/settings), and the page reads only these.

export const agentIds = ["l0", "l1"] as const;
export type AgentId = (typeof agentIds)[number];

export type KnowledgeKind =
  | "catalogue"
  | "faq"
  | "policy"
  | "playbook"
  | "runbook"
  | "errorCodes"
  | "systemMap"
  | "feedback";

export type SourceStatus = "synced" | "syncing" | "stale";

export interface KnowledgeSource {
  id: string;
  kind: KnowledgeKind;
  name: Localized;
  items: number;
  /** Minutes before now that it last synced. */
  syncedMinutesAgo: number;
  status: SourceStatus;
}

export interface AgentTool {
  /** The name the agent calls it by. */
  id: string;
  summary: Localized;
  access: "read" | "write";
  /** The systems it touches, by their internal names. */
  systems: string[];
  /**
   * How the tool really runs today. `model`: the agent's model calls it (L1's tools in
   * backend/app/l1/tools.py). `scripted`: a step the chat runs in its own code, not the model
   * (L0's model only talks, see backend/app/l0/agent.py). `planned`: not built yet. Only a
   * model's tools have a switch.
   */
  wiring: ToolWiring;
  /** Can't be turned off once built; the page says why. */
  locked?: boolean;
}

export type ToolWiring = "model" | "scripted" | "planned";

export interface AgentDefinition {
  id: AgentId;
  name: Localized;
  role: Localized;
  model: string;
  version: string;
  knowledge: KnowledgeSource[];
  tools: AgentTool[];
}

const source = (s: KnowledgeSource) => s;
const tool = (t: AgentTool) => t;

export const agents: Record<AgentId, AgentDefinition> = {
  l0: {
    id: "l0",
    name: { en: "L0 assistant", ar: "المساعد L0" },
    role: {
      en: "Talks to customers in chat and on calls, finds their order and opens a case when it can't help.",
      ar: "يخدم العملاء في المحادثة والمكالمات، ويحدد طلبهم، ويفتح بلاغًا إذا لم يستطع حل المشكلة.",
    },
    // The backend's default (L0_MODEL); with no key set, L0 is rule-based and L1 rigged.
    model: "gpt-oss-120b",
    version: "OpenAI-compatible API",
    knowledge: [
      source({
        id: "plans",
        kind: "catalogue",
        name: { en: "Plans and bundles", ar: "الباقات والإضافات" },
        items: 142,
        syncedMinutesAgo: 12,
        status: "synced",
      }),
      source({
        id: "faq",
        kind: "faq",
        name: { en: "Customer FAQ", ar: "الأسئلة الشائعة للعملاء" },
        items: 318,
        syncedMinutesAgo: 47,
        status: "synced",
      }),
      source({
        id: "order-lookup",
        kind: "policy",
        name: { en: "Order lookup policy", ar: "سياسة البحث عن الطلبات" },
        items: 9,
        syncedMinutesAgo: 3 * 60,
        status: "synced",
      }),
      source({
        id: "masking",
        kind: "policy",
        name: {
          en: "Personal data masking",
          ar: "إخفاء البيانات الشخصية",
        },
        items: 14,
        syncedMinutesAgo: 3 * 60,
        status: "synced",
      }),
      source({
        id: "escalation",
        kind: "playbook",
        name: { en: "Escalation playbook", ar: "دليل التصعيد" },
        items: 26,
        syncedMinutesAgo: 2,
        status: "syncing",
      }),
    ],
    tools: [
      tool({
        id: "lookup_order",
        wiring: "scripted",
        summary: {
          en: "Finds the customer's order from their number.",
          ar: "يجد طلب العميل من رقم جواله.",
        },
        access: "read",
        systems: ["soob-orders"],
      }),
      tool({
        id: "check_payment",
        wiring: "planned",
        summary: {
          en: "Checks whether a payment went through.",
          ar: "يتحقق من إتمام الدفع.",
        },
        access: "read",
        systems: ["soob-payments", "soob-wallet"],
      }),
      tool({
        id: "open_case",
        wiring: "scripted",
        summary: {
          en: "Opens a case for L1 with the customer's own words.",
          ar: "يفتح بلاغًا للمحقق L1 بكلام العميل نفسه.",
        },
        access: "write",
        systems: ["caserelay"],
      }),
      tool({
        id: "send_message",
        wiring: "scripted",
        summary: {
          en: "Sends the customer an update in their language.",
          ar: "يرسل للعميل تحديثًا بلغته.",
        },
        access: "write",
        systems: ["soob-events"],
      }),
      tool({
        id: "handoff_to_human",
        wiring: "planned",
        summary: {
          en: "Passes the conversation to a person.",
          ar: "يحوّل المحادثة إلى موظف.",
        },
        access: "write",
        systems: ["caserelay"],
        locked: true,
      }),
    ],
  },
  l1: {
    id: "l1",
    name: { en: "L1 investigator", ar: "المحقق L1" },
    role: {
      en: "Reads traces, logs and records, then proposes who owns the fault. A person approves every verdict.",
      ar: "يقرأ التتبعات والسجلات والبيانات، ثم يقترح المسؤول عن العطل. ويعتمد موظف كل حكم.",
    },
    // The backend's default (L0_MODEL); with no key set, L0 is rule-based and L1 rigged.
    model: "gpt-oss-120b",
    version: "OpenAI-compatible API",
    knowledge: [
      source({
        id: "runbooks",
        kind: "runbook",
        name: { en: "Fault runbooks", ar: "أدلة معالجة الأعطال" },
        items: 64,
        syncedMinutesAgo: 25,
        status: "synced",
      }),
      source({
        id: "agg-codes",
        kind: "errorCodes",
        name: {
          en: "Aggregator error codes",
          ar: "رموز أخطاء المجمّعين",
        },
        items: 211,
        syncedMinutesAgo: 26 * 60,
        status: "stale",
      }),
      source({
        id: "system-map",
        kind: "systemMap",
        name: { en: "Soob system map", ar: "خريطة أنظمة صوب" },
        items: 38,
        syncedMinutesAgo: 6,
        status: "synced",
      }),
      source({
        id: "verdicts",
        kind: "feedback",
        name: {
          en: "Past verdicts and reviewer edits",
          ar: "الأحكام السابقة وتعديلات المراجعين",
        },
        items: 1_276,
        syncedMinutesAgo: 1,
        status: "syncing",
      }),
    ],
    tools: [
      tool({
        id: "logfire.query_traces",
        wiring: "model",
        summary: {
          en: "Follows one order through every service.",
          ar: "يتتبع الطلب الواحد عبر كل الخدمات.",
        },
        access: "read",
        systems: ["Logfire"],
      }),
      tool({
        id: "logfire.query_logs",
        wiring: "model",
        summary: {
          en: "Searches service logs around the failure.",
          ar: "يبحث في سجلات الخدمات حول وقت العطل.",
        },
        access: "read",
        systems: ["Logfire"],
      }),
      tool({
        id: "logfire.query_metrics",
        wiring: "model",
        summary: {
          en: "Spots spikes in errors and latency.",
          ar: "يرصد الارتفاع في الأخطاء وزمن الاستجابة.",
        },
        access: "read",
        systems: ["Logfire"],
      }),
      tool({
        id: "orders.read",
        wiring: "model",
        summary: {
          en: "Reads the order and its provisioning steps.",
          ar: "يقرأ الطلب وخطوات تفعيله.",
        },
        access: "read",
        systems: ["soob-orders", "soob-sim", "soob-esim"],
      }),
      tool({
        id: "payments.read",
        wiring: "model",
        summary: {
          en: "Reads charges, refunds and wallet entries.",
          ar: "يقرأ المبالغ المخصومة والمستردة وحركات المحفظة.",
        },
        access: "read",
        systems: ["soob-payments", "soob-wallet"],
      }),
      tool({
        id: "aggregator.status",
        wiring: "model",
        summary: {
          en: "Asks the aggregator's API what happened on their side.",
          ar: "يستعلم من واجهة المجمّع عمّا حدث من جهته.",
        },
        access: "read",
        systems: ["Nova", "Rawabi", "Sahab"],
      }),
      tool({
        id: "deploys.recent",
        wiring: "model",
        summary: {
          en: "Lists Soob's recent deploys to a service.",
          ar: "يعرض آخر عمليات النشر على خدمات صوب.",
        },
        access: "read",
        systems: ["soob-deploys"],
      }),
      tool({
        id: "runbooks.search",
        wiring: "model",
        summary: {
          en: "Finds the fault runbook for an error or symptom.",
          ar: "يجد دليل معالجة العطل لخطأ أو عرض معيّن.",
        },
        access: "read",
        systems: ["Runbooks"],
      }),
      tool({
        id: "absher.match_id",
        wiring: "planned",
        summary: {
          en: "Checks the ID on the order against Absher, without seeing it in full.",
          ar: "يطابق الهوية في الطلب مع أبشر دون الاطلاع عليها كاملة.",
        },
        access: "read",
        systems: ["Absher"],
      }),
      tool({
        id: "group_into_incident",
        wiring: "planned",
        summary: {
          en: "Groups cases with the same cause into one incident.",
          ar: "يجمع البلاغات ذات السبب الواحد في حادثة واحدة.",
        },
        access: "write",
        systems: ["caserelay"],
      }),
    ],
  },
};

export const languages = ["ar", "en"] as const;
export type AgentLanguage = (typeof languages)[number];

export const ownerOptions = [
  "soob",
  "aggregator",
  "customer",
  "unknown",
] as const;
export type OwnerOption = (typeof ownerOptions)[number];

export interface L0Settings {
  languages: AgentLanguage[];
  /** Below this confidence in its own answer, L0 hands the customer to a person. */
  handoffConfidence: number;
  maxTurns: number;
  voice: boolean;
}

export interface L1Settings {
  /** Below this confidence L1 says "unknown" instead of naming an owner. */
  ownerConfidence: number;
  owners: OwnerOption[];
  /** Similar open cases before L1 suggests one incident. */
  groupAfter: number;
  /** Seconds L1 may spend on one investigation. */
  timeBudget: number;
}

export interface AgentSettings {
  l0: L0Settings;
  l1: L1Settings;
  tools: Record<AgentId, Record<string, boolean>>;
}

/** The numeric settings' ranges, used by both the sliders and parseSettings. */
export const limits = {
  handoffConfidence: { min: 0.5, max: 0.95, step: 0.05 },
  maxTurns: { min: 2, max: 12, step: 1 },
  ownerConfidence: { min: 0.3, max: 0.9, step: 0.05 },
  groupAfter: { min: 2, max: 10, step: 1 },
  timeBudget: { min: 30, max: 300, step: 30 },
} as const;

/** Only a model's own tools can be turned off: a scripted step or a planned tool has no switch. */
export const switchable = (t: AgentTool) => t.wiring === "model" && !t.locked;

/** The tools that exist today, scripted or the model's: what the Tools tab counts. */
export const builtTools = (a: AgentDefinition) =>
  a.tools.filter((t) => t.wiring !== "planned");

const allTools = (id: AgentId) =>
  Object.fromEntries(agents[id].tools.map((t) => [t.id, true]));

export const DEFAULT_SETTINGS: AgentSettings = {
  l0: {
    languages: ["ar", "en"],
    handoffConfidence: 0.7,
    maxTurns: 6,
    voice: true,
  },
  l1: {
    ownerConfidence: 0.5,
    owners: [...ownerOptions],
    groupAfter: 3,
    timeBudget: 120,
  },
  tools: { l0: allTools("l0"), l1: allTools("l1") },
};

type Bag = Record<string, unknown>;
const bag = (value: unknown): Bag =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Bag)
    : {};

function inRange(value: unknown, key: keyof typeof limits, fallback: number) {
  const { min, max } = limits[key];
  return typeof value === "number" && value >= min && value <= max
    ? value
    : fallback;
}

/** Saved items from a fixed list, in the list's order. */
function subset<T extends string>(value: unknown, options: readonly T[]): T[] {
  if (!Array.isArray(value)) return [];
  return options.filter((o) => value.includes(o));
}

function parseTools(id: AgentId, saved: unknown): Record<string, boolean> {
  const s = bag(saved);
  return Object.fromEntries(
    agents[id].tools.map((t) => [
      t.id,
      !switchable(t) || typeof s[t.id] !== "boolean"
        ? true
        : (s[t.id] as boolean),
    ]),
  );
}

/** Reads saved settings, keeping each valid value and defaulting the rest. Never throws. */
export function parseSettings(raw: string | null): AgentSettings {
  let saved: unknown;
  try {
    saved = raw === null ? null : JSON.parse(raw);
  } catch {
    saved = null;
  }
  const root = bag(saved);
  const l0 = bag(root.l0);
  const l1 = bag(root.l1);
  const tools = bag(root.tools);
  const d = DEFAULT_SETTINGS;
  const langs = subset(l0.languages, languages);
  const owners = subset(l1.owners, ownerOptions);
  return {
    l0: {
      languages: langs.length > 0 ? langs : [...d.l0.languages],
      handoffConfidence: inRange(
        l0.handoffConfidence,
        "handoffConfidence",
        d.l0.handoffConfidence,
      ),
      maxTurns: inRange(l0.maxTurns, "maxTurns", d.l0.maxTurns),
      voice: typeof l0.voice === "boolean" ? l0.voice : d.l0.voice,
    },
    l1: {
      ownerConfidence: inRange(
        l1.ownerConfidence,
        "ownerConfidence",
        d.l1.ownerConfidence,
      ),
      owners: Array.isArray(l1.owners)
        ? subset([...owners, "unknown"], ownerOptions)
        : [...d.l1.owners],
      groupAfter: inRange(l1.groupAfter, "groupAfter", d.l1.groupAfter),
      timeBudget: inRange(l1.timeBudget, "timeBudget", d.l1.timeBudget),
    },
    tools: { l0: parseTools("l0", tools.l0), l1: parseTools("l1", tools.l1) },
  };
}
