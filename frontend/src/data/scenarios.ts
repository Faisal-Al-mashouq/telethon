import type { Scenario, ScenarioId } from "./types";

// Seven seeded demo scenarios. All data is synthetic. Trace, log and metric content is written to
// look like what L1 would pull from Logfire; IDs inside it are partly masked on purpose.

const s1: Scenario = {
  id: 1,
  title: {
    en: "Payment captured, no order created",
    ar: "تم خصم المبلغ ولم يُنشأ الطلب",
  },
  customerStatement: {
    en: "I paid 115 riyals for the 30-day plan and the money left my account, but the app says I have no order.",
    ar: "دفعت 115 ريال للباقة الشهرية وانخصم المبلغ من حسابي، بس التطبيق يقول ما عندي أي طلب.",
  },
  investigation: [
    {
      at: 0,
      label: {
        en: "Read the customer's payments and orders",
        ar: "قراءة مدفوعات العميل وطلباته",
      },
    },
    {
      at: 2.5,
      label: {
        en: "Payment captured, but no order record exists",
        ar: "الدفع مكتمل، ولا يوجد سجل للطلب",
      },
    },
    {
      at: 5,
      label: {
        en: "Traced the payment webhook into soob-orders",
        ar: "تتبع إشعار الدفع حتى خدمة soob-orders",
      },
    },
    {
      at: 8,
      label: {
        en: "soob-orders rejected it with a schema error",
        ar: "رفضته soob-orders بخطأ في بنية البيانات",
      },
    },
    {
      at: 10,
      label: {
        en: "41 more webhooks are stuck since the 6 Dec deploy",
        ar: "41 إشعارًا آخر عالقة منذ تحديث 6 ديسمبر",
      },
    },
    { at: 13, label: { en: "Verdict ready", ar: "الحكم جاهز" } },
  ],
  verdict: {
    owner: "soob",
    confidence: 0.94,
    title: {
      en: "Order service dropped the payment webhook",
      ar: "خدمة الطلبات أسقطت إشعار الدفع",
    },
    description: {
      en: "The payment gateway captured SAR 115 and sent its webhook, but soob-orders rejected it with a schema error introduced in the 6 Dec deploy, so no order was created. The fault is on Soob's side. Replaying the webhook creates the order; no refund is needed.",
      ar: "سجّلت بوابة الدفع مبلغ 115 ريالًا وأرسلت الإشعار، لكن خدمة soob-orders رفضته بسبب خطأ في بنية البيانات ظهر مع تحديث 6 ديسمبر، فلم يُنشأ الطلب. الخلل من جهة صوب. إعادة إرسال الإشعار تُنشئ الطلب، ولا حاجة لاسترداد المبلغ.",
    },
  },
  evidence: {
    traceId: "7d1e04b9c2a35f60",
    trace: [
      {
        id: "a",
        name: "checkout.submit",
        service: "soob-api",
        side: "soob",
        startMs: 0,
        durationMs: 1240,
        status: "ok",
        depth: 0,
      },
      {
        id: "b",
        name: "payments.capture",
        service: "soob-payments",
        side: "soob",
        startMs: 40,
        durationMs: 580,
        status: "ok",
        depth: 1,
      },
      {
        id: "c",
        name: "webhook.dispatch",
        service: "soob-payments",
        side: "soob",
        startMs: 640,
        durationMs: 90,
        status: "ok",
        depth: 1,
      },
      {
        id: "d",
        name: "orders.webhook.receive",
        service: "soob-orders",
        side: "soob",
        startMs: 700,
        durationMs: 60,
        status: "error",
        depth: 2,
        note: "422 schema: channel_ref missing",
      },
      {
        id: "e",
        name: "dlq.enqueue",
        service: "soob-orders",
        side: "soob",
        startMs: 770,
        durationMs: 40,
        status: "ok",
        depth: 2,
      },
    ],
    logs: [
      {
        offsetMs: 610,
        level: "info",
        service: "soob-payments",
        message: "capture succeeded amount=115.00 SAR psp_ref=pi_••••8F2",
      },
      {
        offsetMs: 650,
        level: "info",
        service: "soob-payments",
        message: "webhook dispatched -> soob-orders /v2/webhooks/payment",
      },
      {
        offsetMs: 742,
        level: "error",
        service: "soob-orders",
        message: "422 Unprocessable: payload.channel_ref missing (schema v2.4)",
      },
      {
        offsetMs: 805,
        level: "warn",
        service: "soob-orders",
        message: "webhook moved to dead-letter queue after 3 retries",
      },
    ],
    metric: {
      label: {
        en: "Orders dead-letter queue depth",
        ar: "عمق قائمة الرسائل الفاشلة للطلبات",
      },
      unit: "msgs",
      points: [
        0, 0, 0, 1, 0, 0, 0, 0, 3, 7, 12, 16, 21, 24, 28, 31, 34, 36, 39, 41,
      ],
      spikeFrom: 8,
    },
  },
  customerAck: {
    en: "We found the problem: your payment reached us but our order system didn't record it. Our team is fixing it now, and you won't be charged twice.",
    ar: "وجدنا المشكلة: وصلنا مبلغك لكن نظام الطلبات لم يسجّله. فريقنا يصلحها الآن، ولن يُخصم منك المبلغ مرتين.",
  },
  customerUpdate: {
    en: "Fixed: your 30-day plan is now active. The payment you already made covers it, and nothing extra was charged.",
    ar: "تم الإصلاح: باقتك الشهرية مفعّلة الآن. المبلغ الذي دفعته يغطيها، ولم يُخصم أي مبلغ إضافي.",
  },
  fixNote: {
    en: "Schema fix deployed and the 41 dead-lettered webhooks replayed.",
    ar: "نُشر إصلاح بنية البيانات وأُعيد إرسال الإشعارات الـ41 العالقة.",
  },
};

const s2: Scenario = {
  id: 2,
  title: {
    en: "Nafath identity callback times out",
    ar: "انتهاء مهلة رد التحقق عبر نفاذ",
  },
  customerStatement: {
    en: "Nafath says approved on my phone, but your site keeps spinning and then says verification failed.",
    ar: "نفاذ يقول تمت الموافقة في جوالي، بس موقعكم يحمّل وبعدين يقول فشل التحقق.",
  },
  investigation: [
    {
      at: 0,
      label: {
        en: "Read the customer's verification attempts",
        ar: "قراءة محاولات التحقق للعميل",
      },
    },
    {
      at: 3,
      label: {
        en: "Nafath approved all three attempts",
        ar: "وافق نفاذ على المحاولات الثلاث",
      },
    },
    {
      at: 6,
      label: {
        en: "soob-identity callback ran past Nafath's 10 s limit",
        ar: "تجاوز رد soob-identity مهلة نفاذ البالغة 10 ثوانٍ",
      },
    },
    {
      at: 9,
      label: {
        en: "Callback is waiting on a locked session row",
        ar: "الرد ينتظر سجل جلسة مقفلًا",
      },
    },
    { at: 12, label: { en: "Verdict ready", ar: "الحكم جاهز" } },
  ],
  verdict: {
    owner: "soob",
    confidence: 0.88,
    title: {
      en: "Nafath callback handler is timing out",
      ar: "معالج رد نفاذ يتجاوز المهلة",
    },
    description: {
      en: "Nafath approves the request and calls back, but soob-identity's callback handler waits more than 10 s on a locked session row, so Nafath gives up. Nafath itself is healthy; the fix is in Soob's identity service.",
      ar: "يوافق نفاذ على الطلب ويرسل الرد، لكن معالج الرد في soob-identity ينتظر أكثر من 10 ثوانٍ على سجل جلسة مقفل، فيلغي نفاذ العملية. نفاذ يعمل بشكل سليم، والإصلاح في خدمة الهوية لدى صوب.",
    },
  },
  evidence: {
    traceId: "b3a90f1c66e2d417",
    trace: [
      {
        id: "a",
        name: "identity.verify",
        service: "soob-api",
        side: "soob",
        startMs: 0,
        durationMs: 10400,
        status: "ok",
        depth: 0,
      },
      {
        id: "b",
        name: "nafath.request",
        service: "soob-identity",
        side: "soob",
        startMs: 30,
        durationMs: 210,
        status: "ok",
        depth: 1,
      },
      {
        id: "c",
        name: "nafath.callback",
        service: "soob-identity",
        side: "soob",
        startMs: 320,
        durationMs: 10020,
        status: "error",
        depth: 1,
        note: "timeout after 10 s",
      },
      {
        id: "d",
        name: "sessions.lock_wait",
        service: "soob-identity-db",
        side: "soob",
        startMs: 340,
        durationMs: 9980,
        status: "ok",
        depth: 2,
      },
    ],
    logs: [
      {
        offsetMs: 250,
        level: "info",
        service: "soob-identity",
        message: "nafath request created, waiting for user approval",
      },
      {
        offsetMs: 330,
        level: "info",
        service: "soob-identity",
        message: "callback received status=APPROVED",
      },
      {
        offsetMs: 10320,
        level: "warn",
        service: "soob-identity-db",
        message: "lock wait 9980ms on sessions(id=••••41)",
      },
      {
        offsetMs: 10340,
        level: "error",
        service: "soob-identity",
        message: "callback aborted by caller after 10000ms",
      },
    ],
    metric: {
      label: { en: "Nafath callback p95 latency", ar: "زمن رد نفاذ (p95)" },
      unit: "s",
      points: [
        0.4, 0.5, 0.4, 0.5, 0.6, 0.5, 0.4, 0.6, 2.1, 5.8, 9.6, 10, 10, 9.8, 10,
        10, 9.9, 10, 10, 10,
      ],
      spikeFrom: 8,
    },
  },
  customerAck: {
    en: "We found the problem: Nafath approved you, but our side didn't record it in time. Our team is fixing it now.",
    ar: "وجدنا المشكلة: وافق نفاذ على طلبك، لكن نظامنا لم يسجّل الموافقة في الوقت المحدد. فريقنا يصلحها الآن.",
  },
  customerUpdate: {
    en: "Fixed: identity checks are working again. Please try verifying once more; it should take a few seconds.",
    ar: "تم الإصلاح: التحقق من الهوية يعمل الآن. جرّب التحقق مرة أخرى، ولن يستغرق سوى ثوانٍ.",
  },
  fixNote: {
    en: "Session lock contention removed; callback p95 back under 1 s.",
    ar: "أُزيل التعارض على قفل الجلسات، وعاد زمن الرد تحت ثانية واحدة.",
  },
};

const s3: Scenario = {
  id: 3,
  title: {
    en: "Bundle not applied after top-up",
    ar: "الباقة لم تُفعّل بعد الشحن",
  },
  customerStatement: {
    en: "I topped up 50 and bought the 10 GB bundle. My balance went down but I still have no data.",
    ar: "شحنت 50 واشتريت باقة 10 جيجا، الرصيد نقص بس ما عندي إنترنت.",
  },
  investigation: [
    {
      at: 0,
      label: {
        en: "Read the top-up and bundle purchase",
        ar: "قراءة عملية الشحن وشراء الباقة",
      },
    },
    {
      at: 3,
      label: { en: "Both succeeded in Soob", ar: "نجحت العمليتان في صوب" },
    },
    {
      at: 6,
      label: {
        en: "Nova's charging system accepted the activation",
        ar: "قبل نظام الفوترة لدى نوفا طلب التفعيل",
      },
    },
    {
      at: 9,
      label: {
        en: "No confirmation event arrived in 30 min",
        ar: "لم يصل حدث التأكيد خلال 30 دقيقة",
      },
    },
    {
      at: 12,
      label: {
        en: "Can't tell which side lost the event",
        ar: "تعذّر تحديد الطرف الذي فقد الحدث",
      },
    },
    {
      at: 14,
      label: {
        en: "Verdict ready, low confidence",
        ar: "الحكم جاهز، بثقة منخفضة",
      },
    },
  ],
  verdict: {
    owner: "unknown",
    aggregatorId: "nova",
    confidence: 0.31,
    title: {
      en: "Bundle activation never confirmed; owner unclear",
      ar: "لم يُؤكَّد تفعيل الباقة، والطرف المسؤول غير واضح",
    },
    description: {
      en: "The top-up and the bundle purchase both succeeded in Soob. Nova Mobile's charging system returned 200 to the activation request, but no confirmation event came back within 30 minutes. The logs can't show whether Soob's event consumer missed it or Nova never sent it. A human should decide the owner.",
      ar: "نجح الشحن وشراء الباقة في صوب. أعاد نظام الفوترة لدى نوفا موبايل الرمز 200 لطلب التفعيل، لكن لم يصل حدث التأكيد خلال 30 دقيقة. لا تُظهر السجلات هل فات الحدثُ مستهلكَ الأحداث لدى صوب أم أن نوفا لم ترسله أصلًا. يحتاج القرار إلى مراجع بشري.",
    },
  },
  evidence: {
    traceId: "e81f2c0d94b7a356",
    trace: [
      {
        id: "a",
        name: "bundle.purchase",
        service: "soob-api",
        side: "soob",
        startMs: 0,
        durationMs: 1900,
        status: "ok",
        depth: 0,
      },
      {
        id: "b",
        name: "wallet.debit",
        service: "soob-wallet",
        side: "soob",
        startMs: 20,
        durationMs: 140,
        status: "ok",
        depth: 1,
      },
      {
        id: "c",
        name: "charging.activate_bundle",
        service: "nova-ocs",
        side: "aggregator",
        startMs: 190,
        durationMs: 620,
        status: "ok",
        depth: 1,
      },
      {
        id: "d",
        name: "events.await_confirmation",
        service: "soob-events",
        side: "soob",
        startMs: 830,
        durationMs: 1070,
        status: "error",
        depth: 1,
        note: "no confirmation in 30 min",
      },
    ],
    logs: [
      {
        offsetMs: 160,
        level: "info",
        service: "soob-wallet",
        message: "debit ok amount=50.00 SAR",
      },
      {
        offsetMs: 805,
        level: "info",
        service: "nova-ocs",
        message: "ActivateBundle 200 OK bundle=DATA_10GB",
      },
      {
        offsetMs: 1800000,
        level: "warn",
        service: "soob-events",
        message: "no bundle.activated event for msisdn ••••3318 after 30m",
      },
      {
        offsetMs: 1800020,
        level: "info",
        service: "soob-events",
        message: "consumer lag=0, partition healthy",
      },
    ],
    metric: {
      label: {
        en: "Bundle confirmations per minute",
        ar: "تأكيدات الباقات في الدقيقة",
      },
      unit: "/min",
      points: [
        14, 15, 13, 16, 14, 15, 12, 14, 15, 13, 11, 9, 10, 8, 9, 10, 8, 9, 9, 8,
      ],
      spikeFrom: 10,
    },
  },
  customerAck: {
    en: "We're checking why your data bundle hasn't started. A specialist is reviewing it now.",
    ar: "نتحقق من سبب عدم تفعيل باقة البيانات. أحد المختصين يراجعها الآن.",
  },
  customerUpdate: {
    en: "Fixed: your 10 GB bundle is now active. Restart your phone if data doesn't start within a few minutes.",
    ar: "تم الإصلاح: باقة 10 جيجا مفعّلة الآن. أعد تشغيل جوالك إذا لم تعمل البيانات خلال دقائق.",
  },
  fixNote: {
    en: "Missing confirmation events re-sent and bundle activated.",
    ar: "أُعيد إرسال أحداث التأكيد المفقودة وفُعّلت الباقة.",
  },
};

const s4: Scenario = {
  id: 4,
  title: {
    en: "Activation stuck at provisioning",
    ar: "التفعيل عالق في مرحلة التجهيز",
  },
  customerStatement: {
    en: "My new SIM arrived two days ago and the app still says activating.",
    ar: "وصلتني الشريحة الجديدة من يومين والتطبيق للحين يقول جاري التفعيل.",
  },
  investigation: [
    {
      at: 0,
      label: {
        en: "Read the SIM activation request",
        ar: "قراءة طلب تفعيل الشريحة",
      },
    },
    {
      at: 3,
      label: {
        en: "Soob submitted it to Rawabi; Rawabi accepted it",
        ar: "أرسلته صوب إلى روابي وقبلته روابي",
      },
    },
    {
      at: 6,
      label: {
        en: "Rawabi's job has sat in PENDING_HLR for 41 h",
        ar: "مهمة روابي في حالة PENDING_HLR منذ 41 ساعة",
      },
    },
    {
      at: 9,
      label: {
        en: "Soob-side steps are all complete",
        ar: "خطوات صوب كلها مكتملة",
      },
    },
    { at: 12, label: { en: "Verdict ready", ar: "الحكم جاهز" } },
  ],
  verdict: {
    owner: "aggregator",
    aggregatorId: "rawabi",
    confidence: 0.86,
    title: {
      en: "Rawabi's provisioning job is stuck before the HLR step",
      ar: "مهمة التجهيز لدى روابي عالقة قبل خطوة HLR",
    },
    description: {
      en: "Soob submitted the activation to Rawabi Connect's provisioning API, which accepted it (202), but the job has stayed in PENDING_HLR for over 40 hours. Every status poll returns the same state. Soob's side is complete; Rawabi needs to push the job through their HLR.",
      ar: "أرسلت صوب طلب التفعيل إلى واجهة التجهيز لدى روابي كونكت فقبلته (202)، لكن المهمة بقيت في حالة PENDING_HLR أكثر من 40 ساعة، وكل استعلام عن الحالة يعيد النتيجة نفسها. خطوات صوب مكتملة، وعلى روابي إكمال المهمة في نظام HLR لديها.",
    },
  },
  evidence: {
    traceId: "50c6aa2e1f8d93b4",
    trace: [
      {
        id: "a",
        name: "activation.submit",
        service: "soob-api",
        side: "soob",
        startMs: 0,
        durationMs: 980,
        status: "ok",
        depth: 0,
      },
      {
        id: "b",
        name: "sim.validate",
        service: "soob-sim",
        side: "soob",
        startMs: 25,
        durationMs: 160,
        status: "ok",
        depth: 1,
      },
      {
        id: "c",
        name: "rawabi.provision",
        service: "rawabi-prov",
        side: "aggregator",
        startMs: 210,
        durationMs: 420,
        status: "ok",
        depth: 1,
      },
      {
        id: "d",
        name: "rawabi.job_status",
        service: "rawabi-prov",
        side: "aggregator",
        startMs: 660,
        durationMs: 300,
        status: "error",
        depth: 1,
        note: "PENDING_HLR for 41 h",
      },
    ],
    logs: [
      {
        offsetMs: 590,
        level: "info",
        service: "rawabi-prov",
        message: "POST /provision 202 Accepted job=rp_••••a91",
      },
      {
        offsetMs: 940,
        level: "warn",
        service: "soob-sim",
        message: "job rp_••••a91 state=PENDING_HLR polls=164",
      },
      {
        offsetMs: 955,
        level: "error",
        service: "soob-sim",
        message: "activation exceeded 24h threshold, escalating",
      },
    ],
    metric: {
      label: {
        en: "Rawabi jobs stuck in PENDING_HLR",
        ar: "مهام روابي العالقة في PENDING_HLR",
      },
      unit: "jobs",
      points: [
        1, 0, 1, 1, 0, 1, 2, 4, 6, 7, 9, 9, 10, 12, 12, 13, 14, 14, 15, 15,
      ],
      spikeFrom: 6,
    },
  },
  customerAck: {
    en: "We found the cause: your activation is waiting on Rawabi Connect's network. We've sent them the details and we're tracking the fix.",
    ar: "وجدنا السبب: تفعيلك بانتظار شبكة روابي كونكت. أرسلنا لهم التفاصيل ونتابع الإصلاح.",
  },
  customerUpdate: {
    en: "Fixed: your SIM is active. Restart your phone to connect.",
    ar: "تم الإصلاح: شريحتك مفعّلة. أعد تشغيل جوالك للاتصال بالشبكة.",
  },
  fixNote: {
    en: "Stuck HLR jobs re-queued; all pending activations completed.",
    ar: "أُعيدت جدولة مهام HLR العالقة واكتملت كل التفعيلات المعلقة.",
  },
};

const s5: Scenario = {
  id: 5,
  title: {
    en: "eSIM profile download fails",
    ar: "فشل تنزيل ملف الشريحة الإلكترونية",
  },
  customerStatement: {
    en: "My eSIM won't activate. The QR code scans, but then it says the profile can't be downloaded.",
    ar: "الشريحة الإلكترونية ما تتفعل. أمسح الباركود وبعدين يطلع لي إن الملف ما يمكن تنزيله.",
  },
  investigation: [
    {
      at: 0,
      label: {
        en: "Pulled the order and its eSIM activation trace",
        ar: "سحب الطلب وتتبع تفعيل الشريحة الإلكترونية",
      },
    },
    {
      at: 3,
      label: {
        en: "Found where it stops: Nova's API reports the profile as not released",
        ar: "رصد نقطة التوقف: واجهة نوفا تفيد بأن ملف الشريحة غير مُصدَر",
      },
    },
    {
      at: 6,
      label: {
        en: "Checked Soob's eSIM and order services: healthy",
        ar: "فحص خدمات الشريحة والطلبات لدى صوب: سليمة",
      },
    },
    {
      at: 9,
      label: {
        en: "Matched the same state on 23 Nova eSIM orders in the last 3 hours",
        ar: "مطابقة الحالة نفسها في 23 طلب شريحة إلكترونية من نوفا خلال آخر 3 ساعات",
      },
    },
    {
      at: 10,
      label: {
        en: "Compared the other operators over the same window: 61 of 63 released",
        ar: "مقارنة المشغّلين الآخرين في الفترة نفسها: أُصدر 61 من 63",
      },
    },
    { at: 12, label: { en: "Verdict ready", ar: "الحكم جاهز" } },
  ],
  verdict: {
    owner: "aggregator",
    aggregatorId: "nova",
    confidence: 0.92,
    title: {
      en: "eSIM profiles ordered from Nova in the last 3 hours are not released on its SM-DP+",
      ar: "ملفات الشرائح الإلكترونية المطلوبة من نوفا خلال آخر 3 ساعات غير مُصدَرة على خادم \u2066SM-DP+\u2069 لديها",
    },
    description: {
      en: "Nova Mobile's API accepted the order and returned the activation code, and Soob delivered it to the customer. Nova's API still reports the eSIM profile as not released, so the phone can't download it. The 23 eSIMs ordered from Nova in the last 3 hours are all in the same state, while the other operators released 61 of 63 over the same window. Soob's own services are healthy. Nova needs to release the pending profiles on its SM-DP+ server.",
      ar: "قبلت واجهة نوفا موبايل الطلب وأعادت رمز التفعيل، وسلّمته صوب للعميل. لكن واجهة نوفا ما زالت تفيد بأن ملف الشريحة الإلكترونية غير مُصدَر، فلا يستطيع الجوال تنزيله. الحالة نفسها تنطبق على 23 شريحة إلكترونية طُلبت من نوفا خلال آخر 3 ساعات، بينما أصدر المشغّلون الآخرون 61 من 63 في الفترة نفسها. خدمات صوب سليمة. على نوفا إصدار الملفات المعلّقة على خادم \u2066SM-DP+\u2069 لديها.",
    },
  },
  evidence: {
    traceId: "4f9c2e7a1b0d8e63",
    trace: [
      {
        id: "a",
        name: "esim.activate",
        service: "soob-api",
        side: "soob",
        startMs: 0,
        durationMs: 2380,
        status: "ok",
        depth: 0,
      },
      {
        id: "b",
        name: "order.lookup",
        service: "soob-orders",
        side: "soob",
        startMs: 20,
        durationMs: 65,
        status: "ok",
        depth: 1,
      },
      {
        id: "c",
        name: "nova.create_esim_order",
        service: "nova-api",
        side: "aggregator",
        startMs: 90,
        durationMs: 620,
        status: "ok",
        depth: 1,
      },
      {
        id: "d",
        name: "esim.deliver_activation_code",
        service: "soob-esim",
        side: "soob",
        startMs: 730,
        durationMs: 240,
        status: "ok",
        depth: 1,
      },
      {
        id: "e",
        name: "nova.get_esim_status",
        service: "nova-api",
        side: "aggregator",
        startMs: 1290,
        durationMs: 1060,
        status: "error",
        depth: 1,
        note: "profile not released",
      },
    ],
    logs: [
      {
        offsetMs: 715,
        level: "info",
        service: "soob-esim",
        message:
          "Nova API POST /esim/orders 201, activation code LPA:1$smdp.nova-mobile.sa$••••-7C1A",
      },
      {
        offsetMs: 975,
        level: "info",
        service: "soob-esim",
        message: "QR code sent to the customer by email and in My orders",
      },
      {
        offsetMs: 2345,
        level: "error",
        service: "soob-esim",
        message:
          "Nova API GET /esim/orders/••••1187 200 profile_state=CONFIRMED, expected RELEASED",
      },
      {
        offsetMs: 2370,
        level: "warn",
        service: "soob-esim",
        message:
          "23 Nova eSIM orders in the last 3 hours not released, 0 installs confirmed; other operators 61 of 63 released",
      },
    ],
    metric: {
      label: {
        en: "eSIM install failures per minute",
        ar: "حالات فشل تثبيت الشرائح الإلكترونية في الدقيقة",
      },
      unit: "/min",
      points: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 2, 5, 9, 11, 12, 10, 13, 12],
      spikeFrom: 12,
    },
    peers: {
      label: {
        en: "eSIM profiles released in the last 3 hours",
        ar: "ملفات الشرائح الإلكترونية المُصدَرة خلال آخر 3 ساعات",
      },
      rows: [
        { aggregatorId: "nova", ok: 0, total: 23 },
        { aggregatorId: "rawabi", ok: 27, total: 28 },
        { aggregatorId: "sahab", ok: 34, total: 35 },
      ],
    },
  },
  customerAck: {
    en: "We found the cause: your eSIM is waiting on Nova Mobile's server. We've sent them the details and we're tracking the fix. You don't need to do anything.",
    ar: "وجدنا السبب: شريحتك الإلكترونية بانتظار خادم نوفا موبايل. أرسلنا لهم التفاصيل ونتابع الإصلاح، ولا تحتاج إلى أي إجراء.",
  },
  customerUpdate: {
    en: "Fixed: Nova Mobile has released your eSIM. Open Settings, then Mobile Service, and it will finish downloading. Your number and plan are unchanged.",
    ar: "تم الإصلاح: أصدرت نوفا موبايل شريحتك الإلكترونية. افتح الإعدادات ثم الخدمة الخلوية وسيكتمل التنزيل. رقمك وباقتك كما هما.",
  },
  fixNote: {
    en: "Released 23 profiles stuck in Confirmed state after today's certificate rotation. Downloads succeed again.",
    ar: "أُصدرت 23 ملفًا كانت عالقة في حالة Confirmed بعد تدوير الشهادات اليوم، والتنزيل يعمل الآن.",
  },
};

const s6: Scenario = {
  id: 6,
  title: { en: "Number port-in rejected", ar: "رفض نقل الرقم" },
  customerStatement: {
    en: "I'm moving my number from my old operator and the transfer got rejected with no reason.",
    ar: "أنقل رقمي من مشغلي القديم والنقل انرفض بدون سبب.",
  },
  investigation: [
    {
      at: 0,
      label: { en: "Read the port-in request", ar: "قراءة طلب نقل الرقم" },
    },
    {
      at: 3,
      label: {
        en: "Sahab rejected it with code PR-17",
        ar: "رفضته سحاب بالرمز PR-17",
      },
    },
    {
      at: 6,
      label: {
        en: "The customer's ID matches Absher records",
        ar: "هوية العميل مطابقة لسجلات أبشر",
      },
    },
    {
      at: 9,
      label: {
        en: "PR-17 isn't in Sahab's published error list",
        ar: "الرمز PR-17 غير موجود في قائمة أخطاء سحاب المنشورة",
      },
    },
    {
      at: 12,
      label: {
        en: "Verdict ready, medium confidence",
        ar: "الحكم جاهز، بثقة متوسطة",
      },
    },
  ],
  verdict: {
    owner: "aggregator",
    aggregatorId: "sahab",
    confidence: 0.58,
    title: {
      en: "Sahab likely rejected the port-in on an ID check",
      ar: "يُرجَّح أن سحاب رفضت النقل بسبب التحقق من الهوية",
    },
    description: {
      en: "Sahab Telecom's port-in API rejected the request with a generic code (PR-17). The ID on the order matches Absher records, so the mismatch is probably in Sahab's donor lookup, but PR-17 is undocumented. Likely Sahab, not certain.",
      ar: "رفضت واجهة نقل الأرقام لدى سحاب للاتصالات الطلب برمز عام (PR-17). الهوية في الطلب مطابقة لسجلات أبشر، لذا يُرجَّح أن الخلل في استعلام سحاب عن المشغّل السابق، لكن الرمز PR-17 غير موثق. المسؤول على الأرجح سحاب، دون يقين.",
    },
  },
  evidence: {
    traceId: "c07b5e21a9f3d684",
    trace: [
      {
        id: "a",
        name: "portin.submit",
        service: "soob-api",
        side: "soob",
        startMs: 0,
        durationMs: 1620,
        status: "ok",
        depth: 0,
      },
      {
        id: "b",
        name: "identity.match_absher",
        service: "soob-identity",
        side: "soob",
        startMs: 30,
        durationMs: 410,
        status: "ok",
        depth: 1,
      },
      {
        id: "c",
        name: "sahab.port_request",
        service: "sahab-np",
        side: "aggregator",
        startMs: 470,
        durationMs: 1110,
        status: "error",
        depth: 1,
        note: "rejected PR-17",
      },
    ],
    logs: [
      {
        offsetMs: 430,
        level: "info",
        service: "soob-identity",
        message: "absher match ok national_id=1•••••••42",
      },
      {
        offsetMs: 1575,
        level: "error",
        service: "sahab-np",
        message: "port request rejected code=PR-17 detail=null",
      },
      {
        offsetMs: 1590,
        level: "warn",
        service: "soob-api",
        message: "unknown sahab error code PR-17",
      },
    ],
    metric: {
      label: {
        en: "Sahab port-in rejections per hour",
        ar: "حالات رفض النقل لدى سحاب في الساعة",
      },
      unit: "/h",
      points: [2, 1, 2, 2, 1, 3, 2, 2, 4, 3, 5, 4, 6, 5, 4, 6, 5, 7, 6, 6],
      spikeFrom: 8,
    },
  },
  customerAck: {
    en: "We found the likely cause: your transfer was declined on Sahab Telecom's side. We've sent them the details and we're tracking it.",
    ar: "وجدنا السبب المرجّح: رُفض النقل من جهة سحاب للاتصالات. أرسلنا لهم التفاصيل ونتابع الطلب.",
  },
  customerUpdate: {
    en: "Fixed: your number transfer has been approved. It will move over within 2 hours.",
    ar: "تم الإصلاح: قُبل نقل رقمك، وسينتقل خلال ساعتين.",
  },
  fixNote: {
    en: "Donor lookup corrected; the port-in was resubmitted and approved.",
    ar: "صُحّح الاستعلام عن المشغّل السابق، وأُعيد إرسال طلب النقل وقُبل.",
  },
};

const s7: Scenario = {
  id: 7,
  title: {
    en: "Data bundle active, but no internet",
    ar: "باقة البيانات مفعّلة ولا يوجد إنترنت",
  },
  customerStatement: {
    en: "I bought the 25 GB bundle this morning and it shows as active, but the internet doesn't work at all on my phone.",
    ar: "اشتريت باقة 25 جيجا الصبح وتطلع مفعّلة، بس النت ما يشتغل أبدًا في جوالي.",
  },
  investigation: [
    {
      at: 0,
      label: {
        en: "Checked the bundle on the customer's line",
        ar: "فحص الباقة على خط العميل",
      },
    },
    {
      at: 2.5,
      label: {
        en: "Bundle active at Sahab, nothing used yet",
        ar: "الباقة مفعّلة لدى سحاب، ولم يُستهلك منها شيء",
      },
    },
    {
      at: 5,
      label: {
        en: "Phone is on the network; calls and SMS work",
        ar: "الجوال متصل بالشبكة، والمكالمات والرسائل تعمل",
      },
    },
    {
      at: 8,
      label: {
        en: "No data request from the phone since the bundle started",
        ar: "لم يطلب الجوال أي اتصال بيانات منذ تفعيل الباقة",
      },
    },
    { at: 10, label: { en: "Verdict ready", ar: "الحكم جاهز" } },
  ],
  verdict: {
    owner: "customer",
    confidence: 0.88,
    title: {
      en: "Mobile data is set to the phone's other SIM",
      ar: "بيانات الجوال مضبوطة على الشريحة الأخرى",
    },
    description: {
      en: "The bundle is active on Sahab's network and the phone is registered: calls and SMS go through. But the phone hasn't asked for a single data session on this line since the bundle was activated. The Soob app reports a dual-SIM phone with mobile data set to the other SIM. Nothing is broken at Soob or Sahab; the customer needs to switch mobile data to this line.",
      ar: "الباقة مفعّلة على شبكة سحاب والجوال مسجّل، والمكالمات والرسائل تعمل. لكن الجوال لم يطلب أي اتصال بيانات على هذا الخط منذ تفعيل الباقة. ويُظهر تطبيق صوب أن الجوال ثنائي الشريحة وبيانات الجوال مضبوطة على الشريحة الأخرى. لا يوجد خلل لدى صوب أو سحاب، وعلى العميل تحويل بيانات الجوال إلى هذا الخط.",
    },
  },
  evidence: {
    traceId: "9b31d0e4c7a25f18",
    trace: [
      {
        id: "a",
        name: "data.diagnose",
        service: "soob-api",
        side: "soob",
        startMs: 0,
        durationMs: 1420,
        status: "ok",
        depth: 0,
      },
      {
        id: "b",
        name: "bundle.status",
        service: "soob-orders",
        side: "soob",
        startMs: 30,
        durationMs: 80,
        status: "ok",
        depth: 1,
        note: "active · 0 MB used",
      },
      {
        id: "c",
        name: "provisioning.check",
        service: "sahab-provisioning",
        side: "aggregator",
        startMs: 140,
        durationMs: 410,
        status: "ok",
        depth: 1,
      },
      {
        id: "d",
        name: "network.registration",
        service: "sahab-core",
        side: "aggregator",
        startMs: 580,
        durationMs: 360,
        status: "ok",
        depth: 1,
      },
      {
        id: "e",
        name: "pgw.session_history",
        service: "sahab-pgw",
        side: "aggregator",
        startMs: 970,
        durationMs: 430,
        status: "ok",
        depth: 1,
        note: "0 data sessions since activation",
      },
    ],
    logs: [
      {
        offsetMs: 105,
        level: "info",
        service: "soob-orders",
        message: "bundle SAHAB-DATA-25 active, usage 0 MB",
      },
      {
        offsetMs: 545,
        level: "info",
        service: "sahab-provisioning",
        message: "data service enabled, APN internet.sahab.sa, quota 25600 MB",
      },
      {
        offsetMs: 935,
        level: "info",
        service: "sahab-core",
        message: "registered LTE, last SMS delivered 10:41, imei ••••••••3311",
      },
      {
        offsetMs: 1395,
        level: "warn",
        service: "sahab-pgw",
        message: "no create-session requests from msisdn 9665••••7734 in 26h",
      },
      {
        offsetMs: 1410,
        level: "info",
        service: "soob-api",
        message:
          "app telemetry: dual SIM, cellular data on SIM 2 (this line is SIM 1)",
      },
    ],
    metric: {
      label: {
        en: "Data sessions on the customer's cell per minute",
        ar: "اتصالات البيانات في برج العميل في الدقيقة",
      },
      unit: "/min",
      points: [
        148, 152, 146, 155, 151, 149, 157, 153, 150, 148, 154, 156, 151, 149,
        152, 155, 150, 153, 151, 154,
      ],
    },
  },
  customerAck: {
    en: "Good news: your bundle is active and our network is fine. Your phone is using its other SIM for internet. To fix it, open Settings, then Mobile Data, and choose this line. It should work within a minute. Reply here if it doesn't.",
    ar: "أبشرك: باقتك مفعّلة وشبكتنا سليمة. جوالك يستخدم الشريحة الأخرى للإنترنت. للإصلاح افتح الإعدادات ثم بيانات الجوال واختر هذا الخط، ويُفترض أن يعمل خلال دقيقة. راسلنا هنا إن لم يعمل.",
  },
  customerUpdate: {
    en: "Glad it's working now. Your 25 GB bundle is untouched and runs for 30 days from this morning.",
    ar: "يسعدنا أنه يعمل الآن. باقتك 25 جيجا كاملة وصالحة 30 يومًا من صباح اليوم.",
  },
  fixNote: {
    en: "The customer switched mobile data to the Sahab line; data sessions started at once.",
    ar: "حوّل العميل بيانات الجوال إلى خط سحاب، وبدأت اتصالات البيانات فورًا.",
  },
};

export const scenarios: Record<ScenarioId, Scenario> = {
  1: s1,
  2: s2,
  3: s3,
  4: s4,
  5: s5,
  6: s6,
  7: s7,
};

export const scenarioIds: ScenarioId[] = [1, 2, 3, 4, 5, 6, 7];

/** Seconds until L1 finishes this scenario's investigation. */
export function investigationSeconds(id: ScenarioId): number {
  const steps = scenarios[id].investigation;
  return steps[steps.length - 1].at;
}
