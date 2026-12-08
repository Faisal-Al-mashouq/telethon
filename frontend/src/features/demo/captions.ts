// The caption bar's two texts per frame: the one-line caption and the frame's tangible number,
// filled from the same view models the frame shows, so the words and the screen never disagree.

import type { Locale } from "@/data/types";
import type { Vars } from "@/i18n/translate";
import { formatNumber } from "@/lib/format";
import {
  aggregatorName,
  formatConfidence,
  formatEps,
  formatRate,
  formatSeconds,
} from "./format";
import { OPERATOR_SIZES, formatMultiple, formatSarCompact } from "./scaleModel";
import type { RelayView } from "./stagedRelay";
import type { SentinelView } from "./stagedSentinel";
import { L1_CHECKS, STEPS } from "./steps";

export type Translate = (key: string, vars?: Vars) => string;

export interface CaptionInput {
  step: number;
  sizeIndex: number;
  sentinel: SentinelView;
  relay: RelayView;
  locale: Locale;
}

export interface Caption {
  caption: string;
  number: string;
}

/** The caption and tangible number of a frame, e.g. "312 > 200" under the guardrail. */
export function stageCaption(t: Translate, input: CaptionInput): Caption {
  const { step, sizeIndex, sentinel, relay, locale } = input;
  const num = (n: number) => formatNumber(n, locale);
  const id = STEPS[step].id;
  const key = (k: string) => `steps.${id}.${k}`;
  const incident = sentinel.incident;
  const count = incident?.count ?? 0;
  const cap = incident?.cap ?? 200;
  const owner = relay.verdict.ownerAggregatorId;
  const ownerName = aggregatorName(owner, locale);

  switch (id) {
    case "watching":
      return {
        caption: t(key("caption")),
        number: t(key("number"), {
          lines: num(sentinel.subscribers),
          eps: formatEps(sentinel.eventsPerSecond, locale),
        }),
      };
    case "detect":
      return {
        caption: t(key("caption")),
        number: t(key("number"), {
          count,
          rate: formatRate(incident?.rate ?? 0, locale),
          baseline: formatRate(incident?.baseline ?? 0, locale),
        }),
      };
    case "guardrail":
      return {
        caption: t(key("caption"), { count: num(count), cap: num(cap) }),
        number: t(key("number"), { count: num(count), cap: num(cap) }),
      };
    case "fix": {
      const r = incident?.remediation;
      return {
        caption: t(key("caption"), {
          verified: num(r?.verified ?? 0),
          escalated: num(r?.escalated ?? 0),
        }),
        number: t(key("number"), {
          affected: num(sentinel.tiles.affected),
          contacts: num(sentinel.tiles.contacts),
          tickets: num(sentinel.tiles.tickets),
          verified: num(r?.verified ?? 0),
        }),
      };
    }
    case "chat":
      return { caption: t(key("caption")), number: t(key("number")) };
    case "investigate": {
      const peer = relay.peers.find((p) => p.aggregatorId === owner);
      return {
        caption: t(key("caption")),
        number: t(key("number"), {
          checks: num(relay.calls.length || L1_CHECKS),
          confidence: formatConfidence(relay.verdict.confidence, locale),
          owner: aggregatorName(owner, locale).split(" ")[0],
          ok: num(peer?.ok ?? 0),
          total: num(peer?.total ?? 0),
        }),
      };
    }
    case "approve":
      return {
        caption: t(key("caption")),
        number: t(key("number"), { count: relay.customers }),
      };
    case "partner":
      return {
        caption: t(key("caption")),
        number:
          relay.partner.fixedInMs === undefined
            ? t(key("numberPending"), {
                owner: ownerName,
                told: num(relay.told),
              })
            : t(key("number"), {
                seconds: formatSeconds(relay.partner.fixedInMs, locale),
                told: num(relay.told),
              }),
      };
    case "scale": {
      const size = OPERATOR_SIZES[sizeIndex] ?? OPERATOR_SIZES[0];
      return {
        caption: t(key("caption")),
        number: t(key("number"), {
          costs: formatSarCompact(size.costsCutSar, locale),
          roi: formatMultiple(size.roi, locale),
        }),
      };
    }
  }
}
