// Sentinel snapshots shaped exactly like the backend's (docs/sentinel/DESIGN.md §3.10), for tests
// and for building the UI before the server is up. Every array is filled; nothing is elided.

import type {
  Playbook,
  PreCaseSummary,
  SentinelEventLine,
  SentinelIncident,
  SentinelSnapshot,
} from "@/features/sentinel/types";

/** The moment of the eSIM inject in the design's example. */
export const T = 1765274400000;
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export const backgroundTicker: SentinelEventLine[] = [
  {
    eventId: "bg-000913",
    ts: T + 1610,
    type: "session.started",
    subscriberId: "a91c03f2d4b85e11",
    label: "Galaxy S25 · RUH-03",
  },
  {
    eventId: "bg-000912",
    ts: T + 1540,
    type: "order.created",
    subscriberId: "5be2d07c19a3f468",
    label: "mada · PSP-1",
  },
  {
    eventId: "bg-000911",
    ts: T + 1490,
    type: "payment.captured",
    subscriberId: "5be2d07c19a3f468",
    label: "mada · PSP-1",
  },
  {
    eventId: "bg-000910",
    ts: T + 1420,
    type: "esim.download_completed",
    subscriberId: "c4a1907e3d2b56f0",
    label: "iPhone 17 · pool A",
  },
];

export const violationLine: SentinelEventLine = {
  eventId: "es-0312-f2",
  ts: T - 9 * MIN + 20_000,
  type: "esim.download_failed",
  subscriberId: "0c7d19e2b3a4f580",
  label: "Galaxy A56 5G · A566BXXS6CZK2 · pool B",
  mark: "violation",
};

export const playbooks: Playbook[] = [
  {
    id: "PB-01",
    action: { en: "Re-trigger order creation", ar: "إعادة إنشاء الطلب" },
    verify: { en: "An order exists", ar: "الطلب موجود" },
    risk: "low",
    runsAt: "soob",
    auto: true,
    enabled: true,
    runs: 37,
  },
  {
    id: "PB-02",
    action: { en: "Re-apply the bundle", ar: "إعادة تطبيق الباقة" },
    verify: { en: "A data session starts", ar: "تبدأ جلسة بيانات" },
    risk: "low",
    runsAt: "soob",
    auto: true,
    enabled: true,
    runs: 0,
  },
  {
    id: "PB-03",
    action: {
      en: "Re-send the eSIM profile on the last good template",
      ar: "إعادة إرسال ملف الشريحة على آخر قالب سليم",
    },
    verify: { en: "The eSIM downloads", ar: "الشريحة تنزل" },
    risk: "low",
    runsAt: "aggregator",
    auto: false,
    enabled: true,
    runs: 0,
  },
  {
    id: "PB-04",
    action: { en: "Push APN settings", ar: "إرسال إعدادات نقطة الوصول" },
    verify: { en: "A data session starts", ar: "تبدأ جلسة بيانات" },
    risk: "low",
    runsAt: "aggregator",
    auto: false,
    enabled: true,
    runs: 0,
  },
  {
    id: "PB-05",
    action: { en: "Enable the line", ar: "تفعيل الخط" },
    verify: { en: "The line is enabled", ar: "الخط مفعّل" },
    risk: "low",
    runsAt: "aggregator",
    auto: false,
    enabled: true,
    runs: 0,
  },
  {
    id: "PB-06",
    action: { en: "Retry the Nafath callback", ar: "إعادة محاولة رد نفاذ" },
    verify: { en: "Identity confirmed", ar: "تم تأكيد الهوية" },
    risk: "low",
    runsAt: "soob",
    auto: true,
    enabled: true,
    runs: 0,
  },
  {
    id: "PB-07",
    action: { en: "Resubmit the port request", ar: "إعادة تقديم طلب النقل" },
    verify: { en: "The port moves forward", ar: "طلب النقل يتقدّم" },
    risk: "medium",
    runsAt: "aggregator",
    auto: false,
    enabled: true,
    runs: 0,
  },
  {
    id: "PB-08",
    action: { en: "Issue a SAR 20 credit", ar: "إضافة رصيد 20 ر.س" },
    verify: { en: "Ledger entry recorded", ar: "القيد مسجّل في الدفتر" },
    risk: "medium",
    runsAt: "soob",
    auto: false,
    enabled: true,
    runs: 0,
  },
  {
    id: "PB-09",
    action: { en: "Notify only", ar: "إشعار فقط" },
    verify: { en: "Message sent", ar: "الرسالة انرسلت" },
    risk: "low",
    runsAt: "soob",
    auto: true,
    enabled: true,
    runs: 37,
  },
];

export const paymentIncident: SentinelIncident = {
  id: "inc_001",
  signature: "INV-01|Card · PSP-2|soob",
  ruleId: "INV-01",
  title: {
    en: "Card payments via PSP-2 captured, no order created",
    ar: "مدفوعات البطاقات عبر ⁦PSP-2⁩ انخصمت بدون ما ينشأ الطلب",
  },
  summary: {
    en: "37 customers were charged via Card · PSP-2 and no order opened. It started 2 minutes after soob-orders was deployed. Other routes are normal.",
    ar: "37 عميلًا دفعوا عبر ⁦Card · PSP-2⁩ وما انفتح لهم طلب. بدأت المشكلة بعد دقيقتين من نشر ⁦soob-orders⁩. باقي المسارات سليمة.",
  },
  cohortKey: "Card · PSP-2",
  cohort: { paymentRoute: "Card · PSP-2" },
  status: "resolved",
  owner: "soob",
  basis: "cohort",
  confidence: 0.9,
  firstSeen: T - 20 * MIN,
  openedAt: T - 10 * MIN + 410,
  detectionLatencyMs: 410,
  count: 37,
  blastRadius: 37,
  triangulation: {
    cell: { state: "na" },
    cohort: { state: "high", value: 1.0, baseline: 0.001, n: 37, z: 192.3 },
    line: { state: "normal", isolated: 0, n: 37 },
    apnReject: false,
    row: 2,
  },
  cohortComparison: [
    {
      label: { en: "Card · PSP-2", ar: "⁦Card · PSP-2⁩" },
      n: 37,
      affected: 37,
      rate: 1.0,
      baseline: 0.001,
      isIncidentCohort: true,
    },
    {
      label: { en: "Apple Pay · PSP-1", ar: "⁦Apple Pay · PSP-1⁩" },
      n: 52,
      affected: 0,
      rate: 0,
      baseline: 0.001,
      isIncidentCohort: false,
    },
    {
      label: { en: "mada · PSP-1", ar: "⁦mada · PSP-1⁩" },
      n: 68,
      affected: 0,
      rate: 0,
      baseline: 0.001,
      isIncidentCohort: false,
    },
  ],
  linkedChange: {
    changeId: "dep_soob_orders_412",
    kind: "deploy",
    at: T - 22 * MIN,
    owner: "soob",
    summary: {
      en: "soob-orders 2026.12.09-r3 (build 4127) deployed",
      ar: "نُشر ⁦soob-orders 2026.12.09-r3⁩ (البناء ⁦4127⁩)",
    },
    leadMs: 120000,
  },
  evidence: [
    {
      ts: T - 22 * MIN,
      eventId: "dep-soob-412",
      claim: {
        en: "soob-orders was deployed 2 minutes before the first payment without an order",
        ar: "نُشر ⁦soob-orders⁩ قبل أول دفعة بدون طلب بدقيقتين",
      },
    },
    {
      ts: T - 10 * MIN + 410,
      claim: {
        en: "All 37 captures on Card · PSP-2 have no order after 60 s; the other routes are normal",
        ar: "كل الـ 37 دفعة على ⁦Card · PSP-2⁩ بدون طلب بعد 60 ثانية، والمسارات الثانية سليمة",
      },
    },
  ],
  remediation: {
    playbookIds: ["PB-01"],
    state: "done",
    needsApproval: false,
    approvalReasons: [],
    total: 37,
    pending: 0,
    verifying: 0,
    retried: 0,
    verified: 37,
    escalated: 0,
    startedAt: T - 10 * MIN + 1900,
    finishedAt: T - 10 * MIN + 4900,
  },
  notifications: {
    fixed: {
      en: "Your payment for the line ending ••31 went through, but your order didn't open. We spotted it and fixed it, and your order is now active. There's nothing you need to do. – Sahab Telecom",
      ar: "عميلنا العزيز، وصلت دفعتك للرقم المنتهي بـ ⁦••31⁩ لكن طلبك لم يُنشأ، وقد عالجنا المشكلة وأصبح طلبك مفعّلًا. لا يلزمك أي إجراء. سحاب للاتصالات",
    },
    fixing: {
      en: "Your payment for the line ending ••31 went through, but your order hasn't opened yet. We're fixing it and expect it to be ready by 5:00 PM today. You won't be charged twice. – Sahab Telecom",
      ar: "عميلنا العزيز، وصلت دفعتك للرقم المنتهي بـ ⁦••31⁩ لكن طلبك لم يُنشأ بعد. نعمل على معالجة ذلك ونتوقع جاهزيته قبل الساعة 5:00 م اليوم، ولن يُخصم المبلغ مرة أخرى. سحاب للاتصالات",
    },
    sent: { fixed: 37, fixing: 0 },
    sentByLanguage: { fixed: { ar: 26, en: 11 }, fixing: {} },
    byLanguage: { ar: 26, en: 11 },
    lastSentAt: T - 10 * MIN + 4900,
    sender: "SahabTelecom",
  },
};

export const esimIncident: SentinelIncident = {
  id: "inc_002",
  signature: "INV-04|Galaxy A56 5G|A566BXXS6CZK2|poolB|aggregator:nova",
  ruleId: "INV-04",
  title: {
    en: "eSIM downloads failing on Galaxy A56 5G (A566BXXS6CZK2) with SM-DP+ pool B profiles",
    ar: "فشل تنزيل الشريحة الإلكترونية على ⁦Galaxy A56 5G (A566BXXS6CZK2)⁩ مع ملفات ⁦SM-DP+ pool B⁩",
  },
  summary: {
    en: "312 customers got an activation code but their eSIM never downloaded. Only this phone, firmware and SM-DP+ pool are affected, starting 5 minutes after Nova Mobile changed its pool B profile template. Cells and individual lines look normal.",
    ar: "312 عميلًا استلموا رمز التفعيل لكن شريحتهم الإلكترونية ما نزلت. المشكلة محصورة في هذا الجوال وإصدار النظام ومجموعة ⁦SM-DP+⁩، وبدأت بعد 5 دقائق من تغيير نوفا موبايل لقالب ملفات ⁦pool B⁩. الأبراج والخطوط الفردية سليمة.",
  },
  cohortKey: "Galaxy A56 5G|A566BXXS6CZK2|poolB",
  cohort: {
    deviceModel: "Galaxy A56 5G",
    firmware: "A566BXXS6CZK2",
    esimVendor: "B",
  },
  status: "open",
  owner: "aggregator",
  ownerAggregatorId: "nova",
  basis: "cohort",
  confidence: 0.9,
  firstSeen: T - 115 * MIN,
  openedAt: T + 380,
  detectionLatencyMs: 380,
  count: 312,
  blastRadius: 312,
  triangulation: {
    cell: { state: "normal", value: 1.3, baseline: 2.0 },
    cohort: { state: "high", value: 0.18, baseline: 0.02, n: 1733, z: 47.6 },
    line: { state: "normal", isolated: 0, n: 312 },
    apnReject: false,
    row: 2,
  },
  cohortComparison: [
    {
      label: {
        en: "Galaxy A56 5G · A566BXXS6CZK2 · SM-DP+ pool B",
        ar: "⁦Galaxy A56 5G · A566BXXS6CZK2⁩ · ⁦SM-DP+ pool B⁩",
      },
      n: 1733,
      affected: 312,
      rate: 0.18,
      baseline: 0.02,
      isIncidentCohort: true,
    },
    {
      label: {
        en: "Galaxy A56 5G · A566BXXS6CZK2 · SM-DP+ pool A",
        ar: "⁦Galaxy A56 5G · A566BXXS6CZK2⁩ · ⁦SM-DP+ pool A⁩",
      },
      n: 400,
      affected: 8,
      rate: 0.02,
      baseline: 0.02,
      isIncidentCohort: false,
    },
    {
      label: {
        en: "Galaxy A56 5G · A566BXXS6CZJ1 · SM-DP+ pool B",
        ar: "⁦Galaxy A56 5G · A566BXXS6CZJ1⁩ · ⁦SM-DP+ pool B⁩",
      },
      n: 350,
      affected: 7,
      rate: 0.02,
      baseline: 0.02,
      isIncidentCohort: false,
    },
    {
      label: {
        en: "Other phones · SM-DP+ pool B",
        ar: "جوالات أخرى · ⁦SM-DP+ pool B⁩",
      },
      n: 1100,
      affected: 22,
      rate: 0.02,
      baseline: 0.02,
      isIncidentCohort: false,
    },
    {
      label: {
        en: "Other eSIM activations",
        ar: "تفعيلات شرائح إلكترونية أخرى",
      },
      n: 600,
      affected: 12,
      rate: 0.02,
      baseline: 0.02,
      isIncidentCohort: false,
    },
  ],
  linkedChange: {
    changeId: "NM-CHG-0877",
    kind: "config",
    at: T - 120 * MIN,
    owner: "aggregator",
    ownerAggregatorId: "nova",
    summary: {
      en: "Nova Mobile changed SM-DP+ profile template NM-ESIM-T17 → T18 for pool B",
      ar: "غيّرت نوفا موبايل قالب ملفات ⁦SM-DP+⁩ من ⁦NM-ESIM-T17⁩ إلى ⁦T18⁩ لمجموعة ⁦pool B⁩",
    },
    leadMs: 300000,
  },
  evidence: [
    {
      ts: T - 120 * MIN,
      eventId: "chg-nova-77",
      claim: {
        en: "Nova changed the pool B profile template 5 minutes before the first failure",
        ar: "غيّرت نوفا قالب ملفات ⁦pool B⁩ قبل أول فشل بـ 5 دقائق",
      },
    },
    {
      ts: T + 380,
      claim: {
        en: "18.0% of 1,733 activations in this cohort failed their first download; baseline 2.0% (z = 47.6)",
        ar: "فشل التنزيل الأول في 18.0% من 1,733 تفعيل في هذه الفئة، والمعدل المعتاد 2.0% (⁦z = 47.6⁩)",
      },
    },
  ],
  remediation: {
    playbookIds: ["PB-03"],
    state: "awaiting_approval",
    needsApproval: true,
    approvalReasons: ["blast_radius", "partner_system"],
    total: 312,
    pending: 312,
    verifying: 0,
    retried: 0,
    verified: 0,
    escalated: 0,
  },
  notifications: {
    fixed: {
      en: "Your eSIM for the line ending ••31 couldn't download. We've sent the profile again and it's now installed on your phone. There's nothing you need to do. – Nova Mobile",
      ar: "عميلنا العزيز، تعذّر تنزيل الشريحة الإلكترونية للرقم المنتهي بـ ⁦••31⁩، وقد أعدنا إرسالها وتم تثبيتها. لا يلزمك أي إجراء. نوفا موبايل",
    },
    fixing: {
      en: "We found a problem activating the eSIM for the line ending ••31 and we're fixing it. We expect it to be sorted by 5:00 PM today, and we'll message you as soon as it's done. – Nova Mobile",
      ar: "عميلنا العزيز، رصدنا مشكلة في تفعيل الشريحة الإلكترونية للرقم المنتهي بـ ⁦••31⁩ ونعمل على حلها، ونتوقع حلها قبل الساعة 5:00 م اليوم. سنراسلك فور الانتهاء. نوفا موبايل",
    },
    sent: { fixed: 0, fixing: 0 },
    sentByLanguage: { fixed: {}, fixing: {} },
    byLanguage: { ar: 218, en: 94 },
    sender: "NovaMobile",
  },
};

/** The eSIM incident after approval, part-way: 2 of 4 batches out. */
export const esimRunning: SentinelIncident = {
  ...esimIncident,
  status: "mitigating",
  remediation: {
    ...esimIncident.remediation,
    state: "running",
    approval: { by: "layla", at: T + 18_000 },
    pending: 112,
    verifying: 60,
    verified: 140,
    startedAt: T + 18_000,
  },
};

/** The eSIM incident once every pre-case is verified or with a person: 309 / 3. */
export const esimDone: SentinelIncident = {
  ...esimIncident,
  status: "mitigating",
  remediation: {
    ...esimIncident.remediation,
    state: "done",
    approval: { by: "layla", at: T + 18_000 },
    pending: 0,
    verifying: 0,
    retried: 8,
    verified: 309,
    escalated: 3,
    startedAt: T + 18_000,
    finishedAt: T + 28_000,
  },
  notifications: {
    ...esimIncident.notifications,
    sent: { fixed: 309, fixing: 3 },
    sentByLanguage: {
      fixed: { ar: 216, en: 93 },
      fixing: { ar: 2, en: 1 },
    },
    lastSentAt: T + 28_000,
  },
};

export const silentIncident: SentinelIncident = {
  id: "inc_003",
  signature: "SIL-01|Data-XL|apn-v14|aggregator:rawabi",
  ruleId: "SIL-01",
  title: {
    en: "Paying for data but no sessions for 7 days on Data-XL with APN profile v14",
    ar: "يدفعون للبيانات وما فيه ولا جلسة من 7 أيام على ⁦Data-XL⁩ مع ملف ⁦APN v14⁩",
  },
  summary: {
    en: "412 Rawabi Connect customers have an active, charged data bundle and their phone attaches to the network, but they haven't had a single data session in 7 days. None of them has contacted us.",
    ar: "412 عميل من روابي كونكت باقتهم فعّالة ومدفوعة وجوالهم متصل بالشبكة، لكن ما صار عندهم ولا جلسة بيانات من 7 أيام. ولا واحد منهم تواصل معنا.",
  },
  cohortKey: "Data-XL|apn-v14",
  cohort: { planFamily: "Data-XL", apnProfile: "apn-v14" },
  status: "open",
  owner: "aggregator",
  ownerAggregatorId: "rawabi",
  basis: "cohort",
  confidence: 0.75,
  firstSeen: T + 32_000 - 7 * DAY,
  openedAt: T + 32_400,
  detectionLatencyMs: 420,
  count: 412,
  blastRadius: 412,
  triangulation: {
    cell: { state: "normal", value: 1.2, baseline: 2.0 },
    cohort: { state: "high", value: 0.958, baseline: 0.005, n: 430, z: 280.1 },
    line: { state: "normal", isolated: 0, n: 412 },
    apnReject: false,
    row: 2,
  },
  cohortComparison: [
    {
      label: { en: "Data-XL · APN v14", ar: "⁦Data-XL · APN v14⁩" },
      n: 430,
      affected: 412,
      rate: 0.958,
      baseline: 0.005,
      isIncidentCohort: true,
    },
    {
      label: { en: "Data-XL · APN v13", ar: "⁦Data-XL · APN v13⁩" },
      n: 1170,
      affected: 0,
      rate: 0,
      baseline: 0.005,
      isIncidentCohort: false,
    },
  ],
  evidence: [
    {
      ts: T + 32_400,
      claim: {
        en: "412 of 430 lines on APN v14 attached on at least one day but had 0 data sessions in 7 days; 0 of 1,170 on APN v13",
        ar: "412 من 430 خط على ⁦APN v14⁩ اتصلت بالشبكة يوم واحد على الأقل وما فيها ولا جلسة بيانات خلال 7 أيام، مقابل 0 من 1,170 على ⁦APN v13⁩",
      },
    },
  ],
  remediation: {
    playbookIds: ["PB-04", "PB-08"],
    state: "awaiting_approval",
    needsApproval: true,
    approvalReasons: ["blast_radius", "risk_tier", "partner_system"],
    total: 412,
    pending: 412,
    verifying: 0,
    retried: 0,
    verified: 0,
    escalated: 0,
    creditSar: 20,
  },
  notifications: {
    fixed: {
      en: "Your mobile data on the line ending ••31 wasn't connecting, even though your bundle was active. We've updated your network settings and it's working now. We've also added SAR 20 to your balance for the days you couldn't use it. – Rawabi Connect",
      ar: "عميلنا العزيز، لم تكن خدمة البيانات تعمل على الرقم المنتهي بـ ⁦••31⁩ رغم أن باقتك فعّالة، وقد حدّثنا إعدادات الشبكة وأصبحت تعمل الآن. كما أضفنا 20 ر.س إلى رصيدك عن الأيام التي لم تتمكن فيها من استخدامها. روابي كونكت",
    },
    fixing: {
      en: "Your mobile data on the line ending ••31 isn't connecting, even though your bundle is active. We're fixing it and expect it to work by 7:00 PM today. We've already added SAR 20 to your balance for the days you couldn't use it. – Rawabi Connect",
      ar: "عميلنا العزيز، خدمة البيانات لا تعمل على الرقم المنتهي بـ ⁦••31⁩ رغم أن باقتك فعّالة. نعمل على حلها ونتوقع عودتها قبل الساعة 7:00 م اليوم، وقد أضفنا 20 ر.س إلى رصيدك عن الأيام التي لم تتمكن فيها من استخدامها. روابي كونكت",
    },
    sent: { fixed: 0, fixing: 0 },
    sentByLanguage: { fixed: {}, fixing: {} },
    byLanguage: { ar: 290, en: 122 },
    sender: "RawabiConnect",
  },
};

export const silentDone: SentinelIncident = {
  ...silentIncident,
  status: "mitigating",
  remediation: {
    ...silentIncident.remediation,
    state: "done",
    approval: { by: "layla", at: T + 40_000 },
    pending: 0,
    verifying: 0,
    retried: 12,
    verified: 405,
    escalated: 7,
    startedAt: T + 40_000,
    finishedAt: T + 52_000,
  },
  notifications: {
    ...silentIncident.notifications,
    sent: { fixed: 405, fixing: 7 },
    sentByLanguage: {
      fixed: { ar: 285, en: 120 },
      fixing: { ar: 5, en: 2 },
    },
    lastSentAt: T + 52_000,
  },
};

function precase(
  n: number,
  over: Partial<PreCaseSummary> = {},
): PreCaseSummary {
  const id = String(n).padStart(5, "0");
  return {
    id: `pc_${id}`,
    ruleId: "INV-04",
    subscriberId: `0c7d19e2b3a4${id.slice(1)}`,
    msisdnMasked: `+966 5• ••• ••${String(10 + (n % 90))}`,
    severity: 3,
    detectedAt: T + 380,
    latencyMs: 380,
    owner: "aggregator",
    ownerAggregatorId: "nova",
    status: "open",
    incidentId: "inc_002",
    ...over,
  };
}

export const recentPrecases: PreCaseSummary[] = Array.from(
  { length: 20 },
  (_, i) => precase(349 - i),
);

/** The three eSIM customers whose fix didn't verify, waiting for a person. */
export const esimEscalated: PreCaseSummary[] = [1, 2, 3].map((n) =>
  precase(n, { status: "escalated", escalationReason: "verify_failed" }),
);

/** The demo's first frame: a fresh reset, nothing wrong yet. */
export const openingSnapshot: SentinelSnapshot = {
  revision: 3,
  now: T - 30 * MIN,
  live: {
    subscribers: 12000,
    eventsPerSecond: 21,
    fastLoopMs: 500,
    slowLoopMs: 5000,
  },
  metrics: { contactsDeflected: 0, preventedValueSar: 0, affectedCustomers: 0 },
  counters: {
    eventsProcessed: 640,
    precasesTotal: 0,
    precasesOpen: 0,
    incidentsOpen: 0,
    verified: 0,
    escalated: 0,
    inboundContacts: 0,
    ticketsOpened: 0,
    notificationsSent: 0,
  },
  assumptions: { costPerContactSar: 11, deflectionWindowHours: 24 },
  ticker: backgroundTicker,
  incidents: [],
  recentPrecases: [],
  humanQueue: [],
  playbooks: playbooks.map((p) => ({ ...p, runs: 0 })),
  injected: { payment: false, esim: false, silent: false, control: false },
};

/** DESIGN.md §3.10: the eSIM incident awaiting approval, the payment incident already fixed. */
export const esimAwaitingSnapshot: SentinelSnapshot = {
  revision: 412,
  now: T + 1900,
  live: {
    subscribers: 12000,
    eventsPerSecond: 21,
    fastLoopMs: 500,
    slowLoopMs: 5000,
  },
  metrics: {
    contactsDeflected: 37,
    detectionP50Ms: 380,
    autoFixRate: 1.0,
    falsePositiveRate: 0.0,
    preventedValueSar: 407,
    affectedCustomers: 349,
  },
  counters: {
    eventsProcessed: 11318,
    precasesTotal: 349,
    precasesOpen: 312,
    incidentsOpen: 1,
    verified: 37,
    escalated: 0,
    inboundContacts: 0,
    ticketsOpened: 0,
    notificationsSent: 37,
  },
  assumptions: { costPerContactSar: 11, deflectionWindowHours: 24 },
  ticker: [...backgroundTicker.slice(0, 1), violationLine],
  incidents: [esimIncident, paymentIncident],
  recentPrecases,
  humanQueue: [],
  playbooks,
  injected: { payment: true, esim: true, silent: false, control: false },
};

/** After the whole script: three incidents, 751 verified, 10 with a person, 0 contacts. */
export const fullDemoSnapshot: SentinelSnapshot = {
  ...esimAwaitingSnapshot,
  revision: 520,
  now: T + 60_000,
  metrics: {
    contactsDeflected: 751,
    detectionP50Ms: 400,
    autoFixRate: 1.0,
    falsePositiveRate: 0,
    preventedValueSar: 8261,
    affectedCustomers: 761,
  },
  counters: {
    eventsProcessed: 16210,
    precasesTotal: 761,
    precasesOpen: 0,
    incidentsOpen: 2,
    verified: 751,
    escalated: 10,
    inboundContacts: 0,
    ticketsOpened: 0,
    notificationsSent: 761,
  },
  incidents: [silentDone, esimDone, paymentIncident],
  humanQueue: [
    ...esimEscalated,
    ...[4, 5, 6, 7, 8, 9, 10].map((n) =>
      precase(n, {
        ruleId: "SIL-01",
        status: "escalated",
        escalationReason: "verify_failed",
        ownerAggregatorId: "rawabi",
        incidentId: "inc_003",
      }),
    ),
  ],
  playbooks: playbooks.map((p) =>
    p.id === "PB-03"
      ? { ...p, runs: 320 }
      : p.id === "PB-04"
        ? { ...p, runs: 424 }
        : p.id === "PB-08"
          ? { ...p, runs: 412 }
          : p,
  ),
  injected: { payment: true, esim: true, silent: true, control: false },
};

/** A copy with some fields replaced; the revision moves on so the store takes it. */
export function nextSnapshot(
  base: SentinelSnapshot,
  over: Partial<SentinelSnapshot> = {},
): SentinelSnapshot {
  return { ...base, revision: base.revision + 1, ...over };
}
