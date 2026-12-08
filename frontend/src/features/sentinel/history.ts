// Sample history for Sentinel: what it caught and fixed in the seven days before today. Only
// the past lives here. Today always belongs to the live engine, so nothing in this file is ever
// added to the live tiles, and every screen that shows it marks it as sample data.
import type { Localized } from "@/data/types";
import { isolate } from "./format";
import type { PlaybookId, RuleId, SentinelOwner } from "./types";

export type DaysAgo = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type PastApprover = "layla" | "majed";

export interface PastIncident {
  /** "SEN-1207-0041" style: no run of more than six digits. */
  id: string;
  /** Never 0: today is the live engine's. */
  daysAgo: DaysAgo;
  /** Only rules the engine has. */
  ruleId: Extract<RuleId, "INV-01" | "INV-02" | "INV-04" | "INV-05" | "SIL-01">;
  title: Localized;
  owner: Extract<SentinelOwner, "soob" | "aggregator">;
  ownerAggregatorId?: "nova" | "rawabi" | "sahab";
  /** Language-neutral tokens, rendered left to right. */
  cohort: string;
  affected: number;
  verified: number;
  /** `verified + toPerson === affected`. */
  toPerson: number;
  /** Contacts from verified customers that reached us before their fix did. */
  contactsBeforeFix: number;
  detectionLatencyMs: number;
  /** From opened to finished. */
  fixMinutes: number;
  playbooks: PlaybookId[];
  /** The guardrails: Soob's own low-risk fix under the 200 cap runs alone; a partner's system
   *  or a medium-risk action (the SAR 20 credit) waits for a person. */
  approval: { kind: "auto" } | { kind: "person"; by: PastApprover };
}

const iso = isolate;

/** Newest first. Sunday was the busiest day, Friday the quietest. */
export const PAST_INCIDENTS: readonly PastIncident[] = [
  {
    id: "SEN-1207-0041",
    daysAgo: 1,
    ruleId: "INV-02",
    title: {
      en: "Orders completed on Rawabi Postpaid 175, but lines not provisioned",
      ar: "طلبات مكتملة على روابي مفوتر 175 بس الخطوط ما تجهّزت",
    },
    owner: "aggregator",
    ownerAggregatorId: "rawabi",
    cohort: "RWB-POST-175",
    affected: 46,
    verified: 45,
    toPerson: 1,
    contactsBeforeFix: 2,
    detectionLatencyMs: 620,
    fixMinutes: 12,
    playbooks: ["PB-05"],
    approval: { kind: "person", by: "majed" },
  },
  {
    id: "SEN-1207-0038",
    daysAgo: 1,
    ruleId: "INV-01",
    title: {
      en: "Payments captured via mada · PSP-1, but no order created",
      ar: `مبالغ مخصومة عبر ${iso("mada · PSP-1")} بدون ما ينشأ الطلب`,
    },
    owner: "soob",
    cohort: "mada · PSP-1",
    affected: 9,
    verified: 9,
    toPerson: 0,
    contactsBeforeFix: 0,
    detectionLatencyMs: 310,
    fixMinutes: 2,
    playbooks: ["PB-01"],
    approval: { kind: "auto" },
  },
  {
    id: "SEN-1206-0033",
    daysAgo: 2,
    ruleId: "INV-04",
    title: {
      en: "eSIM downloads failing on iPhone 16 with SM-DP+ pool A profiles",
      ar: `فشل تنزيل الشريحة الإلكترونية على ${iso("iPhone 16")} مع ملفات ${iso("SM-DP+ pool A")}`,
    },
    owner: "aggregator",
    ownerAggregatorId: "sahab",
    cohort: "iPhone 16 · iOS 26.6 · SM-DP+ pool A",
    affected: 23,
    verified: 22,
    toPerson: 1,
    contactsBeforeFix: 1,
    detectionLatencyMs: 440,
    fixMinutes: 14,
    playbooks: ["PB-03"],
    approval: { kind: "person", by: "layla" },
  },
  {
    id: "SEN-1206-0029",
    daysAgo: 2,
    ruleId: "SIL-01",
    title: {
      en: "Paying for data but no data sessions on Sahab Data 25 GB lines",
      ar: "يدفعون مقابل البيانات ولا توجد أي جلسة بيانات على خطوط سحاب بيانات 25 جيجا",
    },
    owner: "aggregator",
    ownerAggregatorId: "sahab",
    cohort: "SHB-DATA-25G · HSS profile 7",
    affected: 58,
    verified: 56,
    toPerson: 2,
    contactsBeforeFix: 3,
    detectionLatencyMs: 3_900,
    fixMinutes: 26,
    playbooks: ["PB-04", "PB-08"],
    approval: { kind: "person", by: "majed" },
  },
  {
    id: "SEN-1205-0024",
    daysAgo: 3,
    ruleId: "INV-05",
    title: {
      en: "eSIMs installed on Galaxy S25 with SM-DP+ pool A profiles, but lines not enabled",
      ar: `الشريحة الإلكترونية انثبتت على ${iso("Galaxy S25")} مع ملفات ${iso("SM-DP+ pool A")} بس الخط ما تفعّل`,
    },
    owner: "aggregator",
    ownerAggregatorId: "nova",
    cohort: "Galaxy S25 · One UI 8.5 · SM-DP+ pool A",
    affected: 17,
    verified: 17,
    toPerson: 0,
    contactsBeforeFix: 0,
    detectionLatencyMs: 510,
    fixMinutes: 7,
    playbooks: ["PB-05"],
    approval: { kind: "person", by: "layla" },
  },
  {
    id: "SEN-1203-0017",
    daysAgo: 5,
    ruleId: "INV-02",
    title: {
      en: "Orders completed on Nova Data 10 GB, but lines not provisioned",
      ar: "طلبات مكتملة على نوفا بيانات 10 جيجا بس الخطوط ما تجهّزت",
    },
    owner: "aggregator",
    ownerAggregatorId: "nova",
    cohort: "NVA-DATA-10G",
    affected: 31,
    verified: 30,
    toPerson: 1,
    contactsBeforeFix: 1,
    detectionLatencyMs: 580,
    fixMinutes: 9,
    playbooks: ["PB-05"],
    approval: { kind: "person", by: "majed" },
  },
  {
    id: "SEN-1202-0012",
    daysAgo: 6,
    ruleId: "INV-01",
    title: {
      en: "Payments captured via SADAD, but no order created",
      ar: `مبالغ مخصومة عبر ${iso("SADAD")} بدون ما ينشأ الطلب`,
    },
    owner: "soob",
    cohort: "SADAD",
    affected: 14,
    verified: 14,
    toPerson: 0,
    contactsBeforeFix: 0,
    detectionLatencyMs: 290,
    fixMinutes: 2,
    playbooks: ["PB-01"],
    approval: { kind: "auto" },
  },
  {
    id: "SEN-1201-0008",
    daysAgo: 7,
    ruleId: "INV-04",
    title: {
      en: "eSIM downloads failing on Galaxy A36 5G with SM-DP+ pool B profiles",
      ar: `فشل تنزيل الشريحة الإلكترونية على ${iso("Galaxy A36 5G")} مع ملفات ${iso("SM-DP+ pool B")}`,
    },
    owner: "aggregator",
    ownerAggregatorId: "rawabi",
    cohort: "Galaxy A36 5G · SM-DP+ pool B",
    affected: 12,
    verified: 11,
    toPerson: 1,
    contactsBeforeFix: 0,
    detectionLatencyMs: 470,
    fixMinutes: 12,
    playbooks: ["PB-03"],
    approval: { kind: "person", by: "layla" },
  },
];

/** Single pre-cases each day that were fixed on their own, too small to group. Oldest first. */
export const LONE_PRECASES_BY_DAY: readonly number[] = [
  21, 18, 24, 11, 19, 27, 23,
];

const DAY_MS = 86_400_000;

/** Verified customers who never had to reach us: the live tile's rule. */
export function contactsAvoided(i: PastIncident): number {
  return i.verified - i.contactsBeforeFix;
}

/** The live tile's rule: avoided contacts × the configured cost per contact, whole riyals. */
export function sarProtected(
  i: PastIncident,
  costPerContactSar: number,
): number {
  return Math.round(contactsAvoided(i) * costPerContactSar);
}

export interface HistoryTotals {
  incidents: number;
  affected: number;
  verified: number;
  toPerson: number;
  contactsAvoided: number;
  sarProtected: number;
  medianLatencyMs: number;
  lonePrecases: number;
  /** Customers in incidents plus lone pre-cases: everyone Sentinel found. */
  customersFound: number;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function historyTotals(
  list: readonly PastIncident[],
  costPerContactSar: number,
): HistoryTotals {
  const sum = (f: (i: PastIncident) => number) =>
    list.reduce((acc, i) => acc + f(i), 0);
  const affected = sum((i) => i.affected);
  const lonePrecases = LONE_PRECASES_BY_DAY.reduce((a, b) => a + b, 0);
  const avoided = sum(contactsAvoided);
  return {
    incidents: list.length,
    affected,
    verified: sum((i) => i.verified),
    toPerson: sum((i) => i.toPerson),
    contactsAvoided: avoided,
    // Rounded once, on the total, like the live tile.
    sarProtected: Math.round(avoided * costPerContactSar),
    medianLatencyMs: median(list.map((i) => i.detectionLatencyMs)),
    lonePrecases,
    customersFound: affected + lonePrecases,
  };
}

/** Customers found each day, oldest first (7 values): incidents plus lone pre-cases. */
export function customersFoundByDay(list: readonly PastIncident[]): number[] {
  return LONE_PRECASES_BY_DAY.map((lone, index) => {
    const daysAgo = 7 - index;
    return (
      lone +
      list
        .filter((i) => i.daysAgo === daysAgo)
        .reduce((acc, i) => acc + i.affected, 0)
    );
  });
}

/** A stable offset within ±3 h per id, so rows sort the same way on every load. */
function hourOffsetMs(id: string): number {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return ((hash % 361) - 180) * 60_000;
}

/** When it was opened, relative to `now` (the snapshot clock when there is one). */
export function occurredAt(i: PastIncident, now: number): number {
  return now - i.daysAgo * DAY_MS + hourOffsetMs(i.id);
}

/** Newest first by `occurredAt`. */
export function sortPast(
  list: readonly PastIncident[],
  now: number,
): PastIncident[] {
  return [...list].sort((a, b) => occurredAt(b, now) - occurredAt(a, now));
}
