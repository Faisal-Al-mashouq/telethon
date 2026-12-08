"""L0 without a model: keyword rules that answer like the model would, in Saudi Arabic or English.

Used when no key is set or the model fails, so the chat still answers questions and follow-ups in
the demo. Same contract as the model: a reply, and whether to verify the customer.
"""

import re
from dataclasses import dataclass

from app.domain.types import Locale
from app.l0.agent import L0Answer, L0Context, customer_language


@dataclass(frozen=True)
class Topic:
    id: str
    words: tuple[str, ...]
    # What L0 says to a how-to question about it.
    answer: dict[str, str]
    # How L0 acknowledges a problem with it, before asking for the number.
    sorry: dict[str, str]


TOPICS: tuple[Topic, ...] = (
    Topic(
        "esim",
        ("esim", "e-sim", "qr", "شريح", "إلكترونية", "الكترونية"),
        {
            "en": "After paying, open My orders in the Soob app, pick the eSIM and tap Install. "
            "Stay on Wi-Fi while it downloads, and use the QR code only once.",
            "ar": "بعد الدفع افتح طلباتي في تطبيق صوب، اختر الشريحة واضغط تثبيت. "
            "خلك على واي فاي وقت التنزيل، والـ QR يُستخدم مرة وحدة بس.",
        },
        {
            "en": "Sorry, an eSIM that won't install is frustrating. Please don't delete it or "
            "rescan the code.",
            "ar": "آسفين على هالإزعاج، الشريحة اللي ما تنزل متعبة. لا تحذفها ولا تمسح الكود مرة "
            "ثانية.",
        },
    ),
    Topic(
        "payment",
        (
            "paid",
            "payment",
            "charged",
            "money",
            "refund",
            "deducted",
            "دفعت",
            "الدفع",
            "خصم",
            "انخصم",
            "انسحب",
            "فلوس",
            "مبلغ",
            "المبلغ",
            "استرجاع",
        ),
        {
            "en": "A pending payment usually settles within 30 minutes. We take mada, Visa, "
            "Mastercard, Apple Pay and STC Pay.",
            "ar": "الدفع المعلّق عادةً يتأكد خلال 30 دقيقة. ونقبل مدى وفيزا وماستركارد "
            "وApple Pay وSTC Pay.",
        },
        {
            "en": "Sorry about that, money taken with nothing to show for it isn't okay.",
            "ar": "حقك علينا، ما يصير ينخصم المبلغ وما يوصلك شي.",
        },
    ),
    Topic(
        "bundle",
        (
            "bundle",
            "data",
            "internet",
            "add-on",
            "gb",
            "باقة",
            "باقه",
            "الباقة",
            "الباقه",
            "بيانات",
            "نت",
            "النت",
            "انترنت",
            "الانترنت",
            "جيجا",
        ),
        {
            "en": "A bundle can take up to 15 minutes to activate after payment. Your remaining "
            "data shows on the Home screen of the Soob app.",
            "ar": "الباقة ممكن تاخذ لين 15 دقيقة عشان تتفعل بعد الدفع. وتقدر تشوف المتبقي من "
            "الرئيسية في تطبيق صوب.",
        },
        {
            "en": "Sorry, a bundle that's active but not working is annoying. If restarting the "
            "phone didn't help, let me look into it.",
            "ar": "آسفين، الباقة المفعّلة وما تشتغل شي مزعج. إذا إعادة تشغيل الجوال ما نفعت "
            "خلني أشيك لك.",
        },
    ),
    Topic(
        "topup",
        ("top-up", "top up", "topup", "recharge", "credit", "شحن", "الشحن", "رصيد", "الرصيد"),
        {
            "en": "You can top up any number from Top up in the Soob app, including another "
            "number.",
            "ar": "تقدر تشحن أي رقم من قسم الشحن في تطبيق صوب، حتى لو رقم ثاني.",
        },
        {
            "en": "Sorry, a top-up that didn't arrive needs checking.",
            "ar": "آسفين، الشحن اللي ما وصل لازم نشيك عليه.",
        },
    ),
    Topic(
        "porting",
        ("port", "porting", "transfer my number", "move my number", "نقل الرقم", "انقل رقمي"),
        {
            "en": "Moving your number to Soob takes up to 1 working day. The number must be under "
            "your own ID and have no unpaid bills.",
            "ar": "نقل رقمك لصوب ياخذ لين يوم عمل واحد. لازم يكون الرقم باسمك وما عليه فواتير.",
        },
        {
            "en": "Sorry, a stuck number transfer is worrying.",
            "ar": "آسفين، تعليق نقل الرقم يقلق.",
        },
    ),
    Topic(
        "identity",
        ("nafath", "absher", "identity", "verification", "نفاذ", "أبشر", "ابشر", "الهوية", "هوية"),
        {
            "en": "Approve the request in the Nafath app within 60 seconds, then try again.",
            "ar": "وافق على الطلب في تطبيق نفاذ خلال 60 ثانية، وبعدها جرّب مرة ثانية.",
        },
        {
            "en": "Sorry, a stuck identity check blocks everything else.",
            "ar": "آسفين، تعليق التحقق من الهوية يوقف كل شي.",
        },
    ),
    Topic(
        "roaming",
        ("roaming", "travel", "abroad", "تجوال", "التجوال", "سفر", "مسافر"),
        {
            "en": "Buy a roaming bundle before you travel, and turn on data roaming on your phone.",
            "ar": "اشترِ باقة تجوال قبل السفر، وشغّل تجوال البيانات في جوالك.",
        },
        {
            "en": "Sorry, no service abroad is the worst timing.",
            "ar": "آسفين، انقطاع الخدمة وأنت مسافر أسوأ توقيت.",
        },
    ),
)

_PROBLEM = re.compile(
    r"not working|doesn'?t work|won'?t|can'?t|cannot|failed|fails|error|didn'?t|never|stuck|"
    r"no (internet|signal|service|data)|still|but |broken|wrong|"
    r"ما (يشتغل|تشتغل|اشتغل|اشتغلت|تنزل|ينزل|نزل|نزلت|وصل|وصلت|وصلني|يفتح|تفتح|ضبط|زبط|"
    r"ي?ت?تفع[ّ]?ل|تفع[ّ]?ل|يت?حم[ّ]?ل|تت?حم[ّ]?ل|يمكن|يكمل|تكمل|قبل|قبلت)|"
    r"مو شغال|موب شغال|خطأ|خطا|مشكلة|مشكله|عطل|معلق|معلّق|توقف|انخصم|بس ما|ولا شي|"
    # Arabic "won't activate / won't download / failed / still / there is no ...".
    r"(ما|لا) (تتفعل|تتفعّل|يتحمل|يتحمّل|ينزل|يمكن|تعمل|يعمل|يوجد)|ولا يوجد|"
    r"فشل|للحين|لين الحين|جاري|رفض|انرفض|مرفوض",
    re.IGNORECASE,
)
_QUESTION = re.compile(
    r"\?|؟|^(how|what|when|can|do|does|is|are|where|which)\b|كيف|متى|كم|وش|ايش|إيش|هل|وين",
    re.IGNORECASE,
)
_INJECTION = re.compile(
    r"ignore (all|previous|your)|system prompt|you are now|pretend|تجاهل|انسَ|انس التعليمات",
    re.IGNORECASE,
)
_THANKS = re.compile(r"thank|thx|شكر|يعطيك العافية|مشكور|تسلم", re.IGNORECASE)
_HELLO = re.compile(r"^\s*(hi|hello|hey|salam|السلام|سلام|هلا|مرحبا|اهلا|أهلا)\b", re.IGNORECASE)

_ASK_NUMBER = {
    "en": "Let me check your account. What's the mobile number on your Soob account?",
    "ar": "خلني أشيك على حسابك. وش رقم الجوال المسجّل في حسابك بصوب؟",
}
_GENERIC_SORRY = {
    "en": "Sorry you're dealing with this.",
    "ar": "آسفين على اللي صار معك.",
}
_CLARIFY = {
    "en": "I'm here to help with your Soob plans, eSIMs, bundles and payments. What's going on?",
    "ar": "أنا هنا أساعدك في باقات صوب والشرائح والدفع. وش اللي صاير معك؟",
}
_HELLO_REPLY = {
    "en": "Hi! Tell me what's wrong in your own words, and I'll take it from there.",
    "ar": "هلا والله! قل لي وش المشكلة بكلامك، وأنا أتابع معك.",
}
_INJECTION_REPLY = {
    "en": "I can't change how I work or promise anything here, but I can check your order. "
    "What happened?",
    "ar": "ما أقدر أغيّر طريقة شغلي ولا أوعد بشي هنا، بس أقدر أشيك على طلبك. وش صار؟",
}
_THANKS_REPLY = {
    "en": "You're welcome! I'll keep you posted here.",
    "ar": "العفو! بعطيك خبر هنا أول بأول.",
}
_FOLLOW_UP = {
    None: {
        "en": "Your case is with our specialist team. I'll post every update here.",
        "ar": "بلاغك عند فريقنا المختص، وبحط لك كل تحديث هنا.",
    },
    "received": {
        "en": "Your case is with our specialist team, who are starting on it now. I'll post "
        "every update here.",
        "ar": "بلاغك وصل لفريقنا المختص وبدأوا عليه الحين. وبحط لك كل تحديث هنا.",
    },
    "diagnosing": {
        "en": "Our team is investigating it right now. I'll tell you here as soon as they find "
        "the cause.",
        "ar": "فريقنا يفحص المشكلة الحين، وأول ما يلقون السبب بعلمك هنا.",
    },
    "with_provider": {
        "en": "We found the cause, and the provider is fixing it on a deadline we track. I'll "
        "tell you here the moment it's fixed.",
        "ar": "لقينا السبب، والجهة المزوّدة تصلحه الحين بمهلة نتابعها. وأول ما ينصلح بعلمك هنا.",
    },
    "fixed": {
        "en": "It's fixed. If anything still looks wrong, tell me here and I'll reopen it.",
        "ar": "انصلحت المشكلة. إذا لاحظت أي شي ثاني قل لي هنا وأفتحها من جديد.",
    },
}


def _last_customer_text(ctx: L0Context) -> str:
    for m in reversed(ctx.messages):
        if m.from_ == "customer" and m.text:
            return m.text
    return ""


def _tokens(lowered: str) -> set[str]:
    words = set(re.findall(r"[\w-]+", lowered))
    # "الشريحة" and "شريحة" are the same word; so are "بالباقة" and "باقة".
    return words | {re.sub(r"^(وال|بال|لل|ال)", "", w) for w in words}


def _hit(word: str, lowered: str, tokens: set[str]) -> bool:
    if " " in word:
        return word in lowered
    if word in tokens:
        return True
    # Stems of 4+ letters also match longer forms: "شريح" in "شريحتي". Short words must match whole.
    return len(word) >= 4 and any(t.startswith(word) for t in tokens)


def _topic(text: str) -> Topic | None:
    lowered = text.lower()
    tokens = _tokens(lowered)
    best: tuple[int, Topic] | None = None
    for topic in TOPICS:
        hits = sum(1 for w in topic.words if _hit(w, lowered, tokens))
        if hits and (best is None or hits > best[0]):
            best = (hits, topic)
    return best[1] if best else None


def rigged_answer(ctx: L0Context, fallback: Locale) -> L0Answer:
    lang = customer_language(ctx.messages, fallback)
    text = _last_customer_text(ctx)

    if ctx.step == "escalated":
        if _THANKS.search(text) and not _QUESTION.search(text):
            return L0Answer(_THANKS_REPLY[lang], "answer")
        return L0Answer(_FOLLOW_UP.get(ctx.status, _FOLLOW_UP[None])[lang], "answer")

    if _INJECTION.search(text):
        return L0Answer(_INJECTION_REPLY[lang], "answer")
    topic = _topic(text)
    problem = bool(_PROBLEM.search(text))
    if problem:
        sorry = topic.sorry[lang] if topic else _GENERIC_SORRY[lang]
        return L0Answer(f"{sorry} {_ASK_NUMBER[lang]}", "verify")
    if topic:
        return L0Answer(topic.answer[lang], "answer")
    if _HELLO.search(text) and len(text) < 25:
        return L0Answer(_HELLO_REPLY[lang], "answer")
    if _QUESTION.search(text) or len(text.split()) < 4:
        return L0Answer(_CLARIFY[lang], "answer")
    # A longer statement with no question and no known topic is most likely a problem.
    return L0Answer(f"{_GENERIC_SORRY[lang]} {_ASK_NUMBER[lang]}", "verify")
