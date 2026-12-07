// What a customer is told, in both languages. The scenario's own wording names the owner L1
// found; once a human routes the case elsewhere, a neutral template names the owner they chose.

import { aggregators } from "./fixtures";
import { scenarios } from "./scenarios";
import type { Case, Localized } from "./types";

type Routed = Pick<Case, "scenarioId" | "verdict">;

function routedAsFound(c: Routed) {
  const found = scenarios[c.scenarioId].verdict;
  return (
    c.verdict.owner === found.owner &&
    (c.verdict.owner === "soob" ||
      c.verdict.aggregatorId === found.aggregatorId)
  );
}

/** The update sent when a human approves: what went wrong and who is fixing it. */
export function customerAck(c: Routed): Localized {
  if (routedAsFound(c)) return scenarios[c.scenarioId].customerAck;
  const aggregator = c.verdict.aggregatorId
    ? aggregators[c.verdict.aggregatorId]
    : undefined;
  if (c.verdict.owner === "aggregator" && aggregator)
    return {
      en: `We found the problem: it's on ${aggregator.name.en}'s side. We've sent them the details and we're tracking their fix. We'll message you as soon as it's done.`,
      ar: `وجدنا المشكلة: الخلل من جهة ${aggregator.name.ar}. أرسلنا لهم التفاصيل ونتابع الإصلاح، وسنراسلك فور الانتهاء.`,
    };
  return {
    en: "We found the problem: it's on our side. Our team is fixing it now, and we'll message you as soon as it's done.",
    ar: "وجدنا المشكلة: الخلل من جهتنا. فريقنا يصلحه الآن، وسنراسلك فور الانتهاء.",
  };
}

/** The update sent when the fix lands. It describes the outcome, so it holds whoever fixed it. */
export function customerFixed(c: Pick<Case, "scenarioId">): Localized {
  return scenarios[c.scenarioId].customerUpdate;
}
