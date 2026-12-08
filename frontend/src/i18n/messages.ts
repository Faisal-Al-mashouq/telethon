// Every UI string, by namespace and locale. Arabic files must mirror the English keys
// (messages.test.ts checks it), plural messages may carry extra Arabic forms.

import arAgents from "@/messages/ar/agents.json";
import arAggregator from "@/messages/ar/aggregator.json";
import arChat from "@/messages/ar/chat.json";
import arCommon from "@/messages/ar/common.json";
import arConsole from "@/messages/ar/console.json";
import arDemo from "@/messages/ar/demo.json";
import arIncident from "@/messages/ar/incident.json";
import arOverview from "@/messages/ar/overview.json";
import arPresenter from "@/messages/ar/presenter.json";
import arScorecard from "@/messages/ar/scorecard.json";
import arSentinel from "@/messages/ar/sentinel.json";
import enAgents from "@/messages/en/agents.json";
import enAggregator from "@/messages/en/aggregator.json";
import enChat from "@/messages/en/chat.json";
import enCommon from "@/messages/en/common.json";
import enConsole from "@/messages/en/console.json";
import enDemo from "@/messages/en/demo.json";
import enIncident from "@/messages/en/incident.json";
import enOverview from "@/messages/en/overview.json";
import enPresenter from "@/messages/en/presenter.json";
import enScorecard from "@/messages/en/scorecard.json";
import enSentinel from "@/messages/en/sentinel.json";
import type { Locale } from "@/data/types";
import type { MessageTree } from "./translate";

const en = {
  common: enCommon,
  console: enConsole,
  incident: enIncident,
  aggregator: enAggregator,
  chat: enChat,
  scorecard: enScorecard,
  presenter: enPresenter,
  overview: enOverview,
  agents: enAgents,
  sentinel: enSentinel,
  demo: enDemo,
};

export type Namespace = keyof typeof en;

export const messages: Record<Locale, Record<Namespace, MessageTree>> = {
  en,
  ar: {
    common: arCommon,
    console: arConsole,
    incident: arIncident,
    aggregator: arAggregator,
    chat: arChat,
    scorecard: arScorecard,
    presenter: arPresenter,
    overview: arOverview,
    agents: arAgents,
    sentinel: arSentinel,
    demo: arDemo,
  },
};

type Leaves<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string
    ? `${P}${K}`
    : T[K] extends { other: string }
      ? `${P}${K}`
      : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

/** Every valid key in a namespace, e.g. MessageKey<"common"> includes "stage.review". */
export type MessageKey<N extends Namespace> = Leaves<(typeof en)[N]>;
