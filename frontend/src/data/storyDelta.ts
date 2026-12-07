// What changed between two DemoData states, small enough to commit one per story step.
// The backend's parity test rebuilds each state as applyDelta(previous, delta), so the format
// must be lossless, including the insertion order of the record maps.

import type { DemoData } from "./state";

const recordKeys = [
  "customers",
  "orders",
  "cases",
  "incidents",
  "aggregatorCases",
] as const;
type RecordKey = (typeof recordKeys)[number];

export interface RecordDelta {
  /** Added or changed entries, in the new state's order. New ids are appended in this order. */
  set: Record<string, unknown>;
  remove: string[];
}

export interface StoryDelta {
  records?: Partial<Record<RecordKey, RecordDelta>>;
  /** Top-level keys replaced whole. */
  replace?: Partial<DemoData>;
}

/** Deep equality as JSON sees it: keys whose value is undefined don't exist. */
function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length)
      return false;
    return a.every((x, i) => sameJson(x, b[i]));
  }
  const ra = a as Record<string, unknown>;
  const rb = b as Record<string, unknown>;
  const keys = (r: Record<string, unknown>) =>
    Object.keys(r).filter((k) => r[k] !== undefined);
  const ka = keys(ra);
  if (ka.length !== keys(rb).length) return false;
  return ka.every((k) => Object.hasOwn(rb, k) && sameJson(ra[k], rb[k]));
}

/** The entries to set and ids to remove, or undefined when replacing the map is simpler. */
function diffRecord(
  prev: Record<string, unknown>,
  next: Record<string, unknown>,
): RecordDelta | undefined {
  const set: Record<string, unknown> = {};
  for (const [id, entry] of Object.entries(next))
    if (!Object.hasOwn(prev, id) || !sameJson(prev[id], entry)) set[id] = entry;
  const remove = Object.keys(prev).filter((id) => !Object.hasOwn(next, id));
  const size = Object.keys(next).length;
  if (Object.keys(set).length + remove.length >= size) return undefined;
  // Applying the delta keeps surviving ids in place and appends new ones; it must give next's order.
  const rebuiltOrder = [
    ...Object.keys(prev).filter((id) => Object.hasOwn(next, id)),
    ...Object.keys(next).filter((id) => !Object.hasOwn(prev, id)),
  ];
  if (!sameJson(rebuiltOrder, Object.keys(next))) return undefined;
  return { set, remove };
}

export function diffData(prev: DemoData, next: DemoData): StoryDelta {
  const records: StoryDelta["records"] = {};
  const replace: Record<string, unknown> = {};
  for (const key of Object.keys(next) as (keyof DemoData)[]) {
    if (sameJson(prev[key], next[key])) continue;
    const isRecord = (recordKeys as readonly string[]).includes(key);
    const delta = isRecord
      ? diffRecord(
          prev[key] as Record<string, unknown>,
          next[key] as Record<string, unknown>,
        )
      : undefined;
    if (delta) records[key as RecordKey] = delta;
    else replace[key] = next[key];
  }
  const out: StoryDelta = {};
  if (Object.keys(records).length > 0) out.records = records;
  if (Object.keys(replace).length > 0)
    out.replace = replace as Partial<DemoData>;
  return out;
}

export function applyDelta(prev: DemoData, delta: StoryDelta): DemoData {
  const next = { ...prev, ...delta.replace } as DemoData;
  for (const [key, change] of Object.entries(delta.records ?? {})) {
    const map: Record<string, unknown> = { ...prev[key as RecordKey] };
    for (const id of change.remove) delete map[id];
    Object.assign(map, change.set);
    (next as unknown as Record<string, unknown>)[key] = map;
  }
  return next;
}
