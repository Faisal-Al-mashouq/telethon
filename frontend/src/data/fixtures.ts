import type {
  Aggregator,
  Customer,
  Localized,
  Order,
  ScenarioId,
} from "./types";

// Synthetic demo data. Every name, number and figure here is invented.

export const REVIEW_SLA_MINUTES = 180;

/** The signed-in L2 reviewer for the demo. */
export const CURRENT_REVIEWER = "layla";
/** The aggregator portal is shown as this aggregator's team by default. */
export const PORTAL_AGGREGATOR = "nova";

export interface Person {
  id: string;
  name: Localized;
  role: Localized;
  kind: "human" | "ai" | "agent" | "system";
}

const person = (p: Person) => p;

export const people: Record<string, Person> = {
  layla: person({
    id: "layla",
    name: { en: "Layla Al-Qahtani", ar: "ليلى القحطاني" },
    role: { en: "L2 reviewer", ar: "مراجِعة L2" },
    kind: "human",
  }),
  majed: person({
    id: "majed",
    name: { en: "Majed Al-Otaibi", ar: "ماجد العتيبي" },
    role: { en: "L2 reviewer", ar: "مراجع L2" },
    kind: "human",
  }),
  platform: person({
    id: "platform",
    name: { en: "Soob platform on-call", ar: "مناوب منصة صوب" },
    role: { en: "Engineering", ar: "الهندسة" },
    kind: "human",
  }),
  payments: person({
    id: "payments",
    name: { en: "Soob payments team", ar: "فريق المدفوعات في صوب" },
    role: { en: "Engineering", ar: "الهندسة" },
    kind: "human",
  }),
  l0: person({
    id: "l0",
    name: { en: "L0 assistant", ar: "المساعد L0" },
    role: { en: "AI front door", ar: "الواجهة الذكية" },
    kind: "ai",
  }),
  l1: person({
    id: "l1",
    name: { en: "L1 investigator", ar: "المحقق L1" },
    role: { en: "AI investigator", ar: "المحقق الذكي" },
    kind: "ai",
  }),
  "nova-agent": person({
    id: "nova-agent",
    name: { en: "Nova Assist", ar: "مساعد نوفا" },
    role: { en: "Nova Mobile's AI agent", ar: "الوكيل الذكي لنوفا موبايل" },
    kind: "agent",
  }),
  "nova-ops": person({
    id: "nova-ops",
    name: { en: "Nova support", ar: "دعم نوفا" },
    role: { en: "Operator team", ar: "فريق المشغّل" },
    kind: "human",
  }),
  "rawabi-ops": person({
    id: "rawabi-ops",
    name: { en: "Rawabi support", ar: "دعم روابي" },
    role: { en: "Operator team", ar: "فريق المشغّل" },
    kind: "human",
  }),
  "sahab-ops": person({
    id: "sahab-ops",
    name: { en: "Sahab support", ar: "دعم سحاب" },
    role: { en: "Operator team", ar: "فريق المشغّل" },
    kind: "human",
  }),
  caserelay: person({
    id: "caserelay",
    name: { en: "CaseRelay", ar: "CaseRelay" },
    role: { en: "System", ar: "النظام" },
    kind: "system",
  }),
};

/** People a case can be reassigned to. */
export const assignees = ["layla", "majed", "platform", "payments"] as const;

export const aggregators: Record<string, Aggregator> = {
  nova: {
    id: "nova",
    name: { en: "Nova Mobile", ar: "نوفا موبايل" },
    slaHours: 4,
    agentConnected: true,
    mcpEndpoint: "https://mcp.caserelay.soob.sa/v1/operators/nova",
  },
  rawabi: {
    id: "rawabi",
    name: { en: "Rawabi Connect", ar: "روابي كونكت" },
    slaHours: 6,
    agentConnected: false,
    mcpEndpoint: "https://mcp.caserelay.soob.sa/v1/operators/rawabi",
  },
  sahab: {
    id: "sahab",
    name: { en: "Sahab Telecom", ar: "سحاب للاتصالات" },
    slaHours: 8,
    agentConnected: false,
    mcpEndpoint: "https://mcp.caserelay.soob.sa/v1/operators/sahab",
  },
};

export const aggregatorIds = ["nova", "rawabi", "sahab"] as const;

/** The aggregator each scenario's orders are served through. */
export const scenarioAggregator: Record<ScenarioId, string> = {
  1: "sahab",
  2: "rawabi",
  3: "nova",
  4: "rawabi",
  5: "nova",
  6: "sahab",
  7: "sahab",
};

/** What each scenario's order looks like to a customer: plain words, never an ID. */
export const scenarioProduct: Record<
  ScenarioId,
  { product: Localized; plainLabel: Localized; plainDetail: Localized }
> = {
  1: {
    product: { en: "Sahab Prepaid 30", ar: "سحاب مسبقة الدفع 30" },
    plainLabel: { en: "30-day prepaid plan", ar: "الباقة الشهرية مسبقة الدفع" },
    plainDetail: {
      en: "Paid Sunday evening · SAR 115",
      ar: "دُفعت مساء الأحد · 115 ريال",
    },
  },
  2: {
    product: { en: "Rawabi Postpaid Plus", ar: "روابي مفوتر بلس" },
    plainLabel: { en: "New postpaid line", ar: "خط مفوتر جديد" },
    plainDetail: {
      en: "Started this morning · waiting for ID check",
      ar: "بدأ صباح اليوم · بانتظار التحقق من الهوية",
    },
  },
  3: {
    product: { en: "Nova Data 10 GB", ar: "نوفا بيانات 10 جيجا" },
    plainLabel: { en: "10 GB data bundle", ar: "باقة بيانات 10 جيجا" },
    plainDetail: {
      en: "Bought after a SAR 50 top-up yesterday",
      ar: "اشتريتها بعد شحن 50 ريالًا أمس",
    },
  },
  4: {
    product: { en: "Rawabi SIM Starter", ar: "روابي شريحة البداية" },
    plainLabel: { en: "New SIM card", ar: "شريحة جديدة" },
    plainDetail: {
      en: "Delivered two days ago · still activating",
      ar: "وصلت قبل يومين · ما زالت قيد التفعيل",
    },
  },
  5: {
    product: {
      en: "Nova 5G Unlimited eSIM",
      ar: "نوفا 5G بلا حدود (شريحة إلكترونية)",
    },
    plainLabel: { en: "5G unlimited eSIM", ar: "شريحة إلكترونية 5G بلا حدود" },
    plainDetail: {
      en: "Bought today · SAR 287.50",
      ar: "اشتريتها اليوم · 287.50 ر.س",
    },
  },
  6: {
    product: { en: "Sahab Port-in", ar: "سحاب نقل رقم" },
    plainLabel: { en: "Moving your number to Sahab", ar: "نقل رقمك إلى سحاب" },
    plainDetail: { en: "Requested on Thursday", ar: "طُلب يوم الخميس" },
  },
  7: {
    product: { en: "Sahab Data 25 GB", ar: "سحاب بيانات 25 جيجا" },
    plainLabel: { en: "25 GB data bundle", ar: "باقة بيانات 25 جيجا" },
    plainDetail: {
      en: "Bought this morning · SAR 95",
      ar: "اشتريتها صباح اليوم · 95 ريال",
    },
  },
};

export const cities: Localized[] = [
  { en: "Riyadh", ar: "الرياض" },
  { en: "Jeddah", ar: "جدة" },
  { en: "Dammam", ar: "الدمام" },
  { en: "Makkah", ar: "مكة المكرمة" },
  { en: "Madinah", ar: "المدينة المنورة" },
  { en: "Khobar", ar: "الخبر" },
  { en: "Abha", ar: "أبها" },
  { en: "Tabuk", ar: "تبوك" },
];

/** Baseline customers behind the seeded queue. */
export const baselineCustomers: Customer[] = [
  {
    id: "c01",
    name: { en: "Abdullah Al-Harbi", ar: "عبدالله الحربي" },
    phone: "+966541208815",
    language: "ar",
    city: cities[0],
  },
  {
    id: "c02",
    name: { en: "Priya Nair", ar: "بريا ناير" },
    phone: "+966559031427",
    language: "en",
    city: cities[1],
  },
  {
    id: "c03",
    name: { en: "Noura Al-Otaibi", ar: "نورة العتيبي" },
    phone: "+966503318842",
    language: "ar",
    city: cities[0],
  },
  {
    id: "c04",
    name: { en: "Khalid Al-Ghamdi", ar: "خالد الغامدي" },
    phone: "+966566720193",
    language: "ar",
    city: cities[1],
  },
  {
    id: "c05",
    name: { en: "Omar Farouk", ar: "عمر فاروق" },
    phone: "+966538846620",
    language: "en",
    city: cities[2],
  },
  {
    id: "c06",
    name: { en: "Reem Al-Shehri", ar: "ريم الشهري" },
    phone: "+966571152038",
    language: "ar",
    city: cities[6],
  },
  {
    id: "c07",
    name: { en: "Joseph Mathew", ar: "جوزيف ماثيو" },
    phone: "+966580447216",
    language: "en",
    city: cities[5],
  },
  {
    id: "c08",
    name: { en: "Lama Al-Dosari", ar: "لمى الدوسري" },
    phone: "+966549920371",
    language: "ar",
    city: cities[2],
  },
  {
    id: "c09",
    name: { en: "Saad Al-Mutairi", ar: "سعد المطيري" },
    phone: "+966512270948",
    language: "ar",
    city: cities[3],
  },
  {
    id: "c10",
    name: { en: "Maha Al-Qahtani", ar: "مها القحطاني" },
    phone: "+966561184403",
    language: "ar",
    city: cities[4],
  },
  {
    id: "c11",
    name: { en: "Fahad Al-Zahrani", ar: "فهد الزهراني" },
    phone: "+966507734520",
    language: "ar",
    city: cities[7],
  },
];

/** The visitor in the web chat (Scenario 5 story). */
export const chatCustomer: Customer = {
  id: "c-chat",
  name: { en: "Hana Yousef", ar: "هناء يوسف" },
  phone: "+966552147731",
  language: "en",
  city: cities[0],
};

/** Hana's recent orders, shown in the chat as plain-language cards. */
export const chatOrders: Order[] = [
  {
    id: "ORD-77812",
    customerId: chatCustomer.id,
    aggregatorId: "nova",
    ...scenarioProduct[5],
    purchasedMinutesAgo: 55,
  },
  {
    id: "ORD-77544",
    customerId: chatCustomer.id,
    aggregatorId: "sahab",
    product: { en: "Sahab top-up SAR 50", ar: "شحن سحاب 50 ريال" },
    plainLabel: {
      en: "SAR 50 top-up for your other number",
      ar: "شحن 50 ريالًا لرقمك الآخر",
    },
    plainDetail: { en: "Last week", ar: "الأسبوع الماضي" },
    purchasedMinutesAgo: 9800,
  },
  {
    id: "ORD-76102",
    customerId: chatCustomer.id,
    aggregatorId: "nova",
    product: { en: "Nova Data add-on 5 GB", ar: "نوفا إضافة بيانات 5 جيجا" },
    plainLabel: { en: "5 GB data add-on", ar: "إضافة بيانات 5 جيجا" },
    plainDetail: {
      en: "Three weeks ago · used up",
      ar: "قبل ثلاثة أسابيع · مستهلكة",
    },
    purchasedMinutesAgo: 30200,
  },
];

/** The one-time code the mock SMS "sends". Shown as a hint in the demo. */
export const DEMO_OTP = "482916";

export interface SeedCase {
  id: string;
  scenarioId: ScenarioId;
  customerId: string;
  channel: "chat" | "voice";
  openedMinutesAgo: number;
  stage: "review" | "with_owner" | "fixed";
  incidentId?: string;
  approvedMinutesAgo?: number;
  approvedBy?: string;
  aggregatorCaseId?: string;
  /** This customer's own words, when the scenario's usual statement would repeat another case's. */
  statement?: Localized;
}

export const seedCases: SeedCase[] = [
  {
    id: "CR-24811",
    scenarioId: 1,
    customerId: "c01",
    channel: "voice",
    openedMinutesAgo: 170,
    stage: "review",
  },
  {
    id: "CR-24814",
    scenarioId: 6,
    customerId: "c02",
    channel: "chat",
    openedMinutesAgo: 196,
    stage: "review",
    statement: {
      en: "port in rejected again, what's the reason?",
      ar: "نقل الرقم انرفض مرة ثانية، وش السبب؟",
    },
  },
  {
    id: "CR-24818",
    scenarioId: 4,
    customerId: "c03",
    channel: "chat",
    openedMinutesAgo: 135,
    stage: "review",
    incidentId: "INC-0409",
  },
  {
    id: "CR-24820",
    scenarioId: 4,
    customerId: "c04",
    channel: "voice",
    openedMinutesAgo: 118,
    stage: "review",
    incidentId: "INC-0409",
    statement: {
      en: "new sim still says activating after 2 days??",
      ar: "استلمت شريحة روابي من يومين وما فيها شبكة نهائيًا، وش السالفة؟",
    },
  },
  {
    id: "CR-24823",
    scenarioId: 4,
    customerId: "c05",
    channel: "chat",
    openedMinutesAgo: 96,
    stage: "review",
    incidentId: "INC-0409",
    statement: {
      en: "Got the Rawabi SIM the day before yesterday, still no signal and the app says activating.",
      ar: "الشريحة وصلت أمس الأول وللحين مكتوب جاري التفعيل.",
    },
  },
  {
    id: "CR-24826",
    scenarioId: 2,
    customerId: "c06",
    channel: "voice",
    openedMinutesAgo: 64,
    stage: "review",
  },
  {
    id: "CR-24827",
    scenarioId: 7,
    customerId: "c11",
    channel: "chat",
    openedMinutesAgo: 41,
    stage: "review",
  },
  {
    id: "CR-24829",
    scenarioId: 3,
    customerId: "c07",
    channel: "chat",
    openedMinutesAgo: 28,
    stage: "review",
  },
  {
    id: "CR-24790",
    scenarioId: 6,
    customerId: "c08",
    channel: "chat",
    openedMinutesAgo: 470,
    stage: "with_owner",
    approvedMinutesAgo: 420,
    approvedBy: "majed",
    aggregatorCaseId: "AC-1036",
  },
  {
    id: "CR-24772",
    scenarioId: 4,
    customerId: "c09",
    channel: "voice",
    openedMinutesAgo: 1620,
    stage: "fixed",
    approvedMinutesAgo: 1580,
    approvedBy: "majed",
    aggregatorCaseId: "AC-1034",
    statement: {
      en: "Hi, the SIM was delivered two days ago. I put it in but there's no network, just 'Activation in progress'.",
      ar: "السلام عليكم، شريحتي الجديدة ما تفعلت للحين، ركبتها في الجوال وما فيه شبكة.",
    },
  },
  {
    id: "CR-24701",
    scenarioId: 5,
    customerId: "c10",
    channel: "chat",
    openedMinutesAgo: 2950,
    stage: "fixed",
    approvedMinutesAgo: 2910,
    approvedBy: "layla",
    aggregatorCaseId: "AC-1031",
  },
];

export interface SeedAggregatorCase {
  id: string;
  aggregatorId: string;
  scenarioId: ScenarioId;
  sourceCaseId: string;
  sentMinutesAgo: number;
  status: "new" | "fixed";
  /** Minutes from sending to the fix, for fixed cases. */
  fixedAfterMinutes?: number;
  fixedBy?: string;
  remindersAtMinutesAfterSend?: number[];
}

export const seedAggregatorCases: SeedAggregatorCase[] = [
  {
    id: "AC-1036",
    aggregatorId: "sahab",
    scenarioId: 6,
    sourceCaseId: "CR-24790",
    sentMinutesAgo: 420,
    status: "new",
    remindersAtMinutesAfterSend: [240, 360],
  },
  {
    id: "AC-1034",
    aggregatorId: "rawabi",
    scenarioId: 4,
    sourceCaseId: "CR-24772",
    sentMinutesAgo: 1580,
    status: "fixed",
    fixedAfterMinutes: 192,
    fixedBy: "rawabi-ops",
  },
  {
    id: "AC-1031",
    aggregatorId: "nova",
    scenarioId: 5,
    sourceCaseId: "CR-24701",
    sentMinutesAgo: 2910,
    status: "fixed",
    fixedAfterMinutes: 74,
    fixedBy: "nova-agent",
  },
];

/** Thirty days of history per aggregator, before today's live cases. */
export const aggregatorHistory: Record<
  string,
  {
    closedCases: number;
    totalFixMinutes: number;
    slaBreaches: number;
    repeatIssues: number;
  }
> = {
  nova: {
    closedCases: 30,
    totalFixMinutes: 30 * 96,
    slaBreaches: 1,
    repeatIssues: 2,
  },
  rawabi: {
    closedCases: 17,
    totalFixMinutes: 17 * 212,
    slaBreaches: 3,
    repeatIssues: 1,
  },
  sahab: {
    closedCases: 11,
    totalFixMinutes: 11 * 455,
    slaBreaches: 4,
    repeatIssues: 2,
  },
};

/** Thirty days of AI history, before today's live cases. */
export const aiHistory = {
  l0Conversations: 4820,
  l0Resolved: 3280,
  l1Verdicts: 1540,
  l1VerdictsKept: 1341,
};

/** Generated customers draw their name, language and city from these tables (see makeCustomer). */
export const firstNames: { name: Localized; language: "ar" | "en" }[] = [
  { name: { en: "Mohammed", ar: "محمد" }, language: "ar" },
  { name: { en: "Sara", ar: "سارة" }, language: "ar" },
  { name: { en: "Fahad", ar: "فهد" }, language: "ar" },
  { name: { en: "Aisha", ar: "عائشة" }, language: "en" },
  { name: { en: "Yazeed", ar: "يزيد" }, language: "ar" },
  { name: { en: "Dana", ar: "دانة" }, language: "ar" },
  { name: { en: "Hassan", ar: "حسن" }, language: "en" },
  { name: { en: "Ghadah", ar: "غادة" }, language: "ar" },
  { name: { en: "Turki", ar: "تركي" }, language: "ar" },
  { name: { en: "Maria", ar: "ماريا" }, language: "en" },
  { name: { en: "Waleed", ar: "وليد" }, language: "ar" },
  { name: { en: "Rana", ar: "رنا" }, language: "ar" },
  { name: { en: "Nasser", ar: "ناصر" }, language: "ar" },
  { name: { en: "Fatima", ar: "فاطمة" }, language: "en" },
  { name: { en: "Ali", ar: "علي" }, language: "ar" },
  { name: { en: "Shahad", ar: "شهد" }, language: "ar" },
  { name: { en: "Ibrahim", ar: "إبراهيم" }, language: "ar" },
];

export const lastNames: Localized[] = [
  { en: "Al-Zahrani", ar: "الزهراني" },
  { en: "Al-Malki", ar: "المالكي" },
  { en: "Al-Shammari", ar: "الشمري" },
  { en: "Siddiqui", ar: "صديقي" },
  { en: "Al-Anazi", ar: "العنزي" },
  { en: "Al-Subaie", ar: "السبيعي" },
  { en: "Raza", ar: "رضا" },
  { en: "Al-Amri", ar: "العمري" },
  { en: "Al-Rashid", ar: "الراشد" },
  { en: "Santos", ar: "سانتوس" },
  { en: "Al-Juhani", ar: "الجهني" },
  { en: "Al-Hajri", ar: "الهاجري" },
  { en: "Al-Yami", ar: "اليامي" },
  { en: "Khan", ar: "خان" },
];

/** Deterministic generated customer number `n` (0-based), used for triggers and "Spawn 20". */
export function makeCustomer(n: number): Customer {
  const first = firstNames[n % firstNames.length];
  const last = lastNames[(n * 5 + 3) % lastNames.length];
  const digits = String(50_000_000 + ((n * 7_919_311) % 49_999_999)).padStart(
    8,
    "0",
  );
  return {
    id: `g${String(n).padStart(3, "0")}`,
    name: {
      en: `${first.name.en} ${last.en}`,
      ar: `${first.name.ar} ${last.ar}`,
    },
    phone: `+9665${digits}`,
    language: first.language,
    city: cities[(n * 3) % cities.length],
  };
}

export function makeOrder(
  id: string,
  customerId: string,
  scenarioId: ScenarioId,
): Order {
  return {
    id,
    customerId,
    aggregatorId: scenarioAggregator[scenarioId],
    ...scenarioProduct[scenarioId],
    purchasedMinutesAgo: 600,
  };
}
