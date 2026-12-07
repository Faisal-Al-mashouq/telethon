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
    (c.verdict.owner !== "aggregator" ||
      c.verdict.aggregatorId === found.aggregatorId)
  );
}

/** The update sent when a human approves: what went wrong and who is fixing it. */
export function customerAck(c: Routed): Localized {
  if (routedAsFound(c)) return scenarios[c.scenarioId].customerAck;
  const aggregator = c.verdict.aggregatorId
    ? aggregators[c.verdict.aggregatorId]
    : undefined;
  if (c.verdict.owner === "customer")
    return {
      en: "We checked our systems and our partner's, and both are working. The problem is a setting on your side. One of our team will message you shortly with the steps to fix it.",
      ar: "فحصنا أنظمتنا وأنظمة شريكنا وكلها تعمل، والمشكلة في إعداد من جهتك. سيراسلك أحد أعضاء فريقنا قريبًا بخطوات الإصلاح.",
    };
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

/** The update sent when the fix lands. After a reroute it names no one, so it can't contradict the ack. */
export function customerFixed(c: Routed): Localized {
  if (routedAsFound(c)) return scenarios[c.scenarioId].customerUpdate;
  return {
    en: "Good news: the problem is fixed, and everything should work now. If it doesn't, reply here and we'll pick it up.",
    ar: "أخبار سارّة: تم إصلاح المشكلة، ويُفترض أن كل شيء يعمل الآن. إن استمر الخلل فراسلنا هنا وسنتابع.",
  };
}
