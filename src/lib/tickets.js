export const eventDetails = {
  title: "ليلة المهرجان",
  englishTitle: "NOXARA Festival Night",
  artists: ["عصام صاصا", "مصطفي عناب"],
  date: "الجمعة 29 مايو 2026",
  eventDateIso: "2026-05-29T20:00:00+03:00",
  gatesOpen: "4:00 عصرا",
  showStarts: "8:00 مساء",
  time: "فتح البوابات 4:00 عصرا، بداية الحفل 8:00 مساء",
  venue: "نادي وفندق 6 أكتوبر للقوات المسلحة، بورسعيد",
  city: "بورسعيد",
  dressCode: "بيربل أو أسود",
  ageRestriction: "ممنوع دخول الأطفال أقل من 12 سنة",
  paymentMethod: "الدفع عن طريق إنستاباي",
  instapayHandle: "01010770949",
  instapayNote: "رقم التحويل على إنستاباي: 01010770949",
  instapayLink: "https://ipn.eg/S/haniinsaber/instapay/5gFUmJ",
  whatsappDisplay: "01055383389",
  whatsappNumber: "201055383389",
  salesOutlets: ["nook", "Tivoli"],
};

export const artistCards = [
  {
    name: "عصام صاصا",
    role: "Main Artist",
    note: "ليلة مهرجان بصوت وطاقة الشارع",
    gradient: "from-[#f24aa7] to-[#8d4cff]",
    posterSrc: "/artists/essam-sasa.jpg",
  },
  {
    name: "مصطفي عناب",
    role: "Live Performance",
    note: "أجواء حفلات ومهرجانات طول الليل",
    gradient: "from-[#8d4cff] to-[#20d7ff]",
    posterSrc: "/artists/mostafa-3enba.jpg",
  },
];

export const ticketCategories = [
  {
    id: "regular",
    title: "Regular",
    arabicTitle: "Regular",
    price: 600,
    capacity: 400,
    color: "from-[#f24aa7] to-[#8d4cff]",
    border: "border-[#f24aa7]",
    features: ["Entry to Regular zone", "Separate QR for each person", "Good for solo or group bookings"],
  },
  {
    id: "fanpit",
    title: "Fan Pit",
    arabicTitle: "Fan Pit",
    price: 900,
    capacity: 180,
    color: "from-[#20d7ff] to-[#8d4cff]",
    border: "border-[#20d7ff]",
    features: ["Closer to the stage", "Faster entry lane", "Better concert view"],
  },
  {
    id: "vip",
    title: "VIP",
    arabicTitle: "VIP",
    price: 1200,
    capacity: 80,
    color: "from-[#8d4cff] via-[#f24aa7] to-[#20d7ff]",
    border: "border-[#a56bff]",
    features: ["Private entry gate", "Premium area", "Most comfortable experience"],
  },
];

export const defaultTicketTypes = ticketCategories;

export const coupons = {
  NOXARA10: { code: "NOXARA10", label: "خصم 10%", type: "percent", value: 10 },
  CREW15: { code: "CREW15", label: "خصم 15%", type: "percent", value: 15 },
  VIP100: { code: "VIP100", label: "خصم 100 جنيه", type: "fixed", value: 100 },
};

export const entryRules = [
  "الدريس كود: بيربل أو أسود.",
  "ممنوع دخول الأطفال أقل من 12 سنة.",
  "فتح البوابات الساعة 4:00 عصرا وبداية الحفل الساعة 8:00 مساء.",
  "الدفع عن طريق إنستاباي، وبعد التحويل اضغط زر واتساب وابعت سكرين شوت الدفع على 01055383389.",
  "كل QR صالح لدخول شخص واحد ومرة واحدة فقط.",
  "ممنوع مشاركة QR بعد الموافقة لأنه سيتم تعطيله بعد أول فحص.",
  "يرجى الالتزام بتعليمات الأمن والمنظمين عند البوابة.",
];

export const faqItems = [
  {
    question: "هل التذكرة بتتأكد مباشرة بعد الحجز؟",
    answer: "لا. الطلب يدخل مراجعة، وبعد التأكد من سكرين شوت التحويل على واتساب يتم إصدار QR.",
  },
  {
    question: "أبعت سكرين شوت الدفع فين؟",
    answer: "اضغط زر واتساب بعد الحجز وابعت سكرين شوت التحويل على رقم 01055383389 مع رقم الطلب.",
  },
  {
    question: "هل QR ينفع يستخدم أكتر من مرة؟",
    answer: "لا. كل QR صالح لدخول شخص واحد ومرة واحدة فقط، وبعد الفحص يتحول لمستخدم.",
  },
  {
    question: "هل الأطفال مسموح لهم بالدخول؟",
    answer: "ممنوع دخول الأطفال أقل من 12 سنة.",
  },
];

export const refundTerms = [
  "التذكرة لا تعتبر مؤكدة إلا بعد موافقة الإدارة وظهور QR في حسابك.",
  "في حالة إرسال بيانات تحويل غير واضحة قد يتم تأخير الموافقة لحين المراجعة.",
  "لا يتم استبدال QR أو إعادة استخدامه بعد فحصه عند البوابة.",
  "الدخول يخضع لتعليمات الأمن والمنظمين والدريس كود المعلن.",
];

export function getTicketById(id) {
  return ticketCategories.find((ticket) => ticket.id === id) || ticketCategories[0];
}

export function formatPrice(price) {
  return `${Number(price || 0).toLocaleString("ar-EG")} جنيه`;
}

export function normalizeCoupon(code) {
  return (code || "").trim().toUpperCase();
}

export function getCoupon(code) {
  return coupons[normalizeCoupon(code)] || null;
}

export function calculateDiscount(subtotal, code) {
  const coupon = getCoupon(code);
  if (!coupon) return 0;
  if (coupon.type === "percent") return Math.round((subtotal * coupon.value) / 100);
  return Math.min(subtotal, coupon.value);
}

export function makeTicketToken() {
  return `NOX-${crypto.randomUUID()}`;
}

export function makeWhatsappLink(orderId, category, total) {
  const message = [
    "أهلا NOXARA، تم تحويل قيمة التذاكر عن طريق إنستاباي.",
    `الحفلة: ${eventDetails.title}`,
    `رقم الطلب: ${orderId}`,
    `الفئة: ${category}`,
    `الإجمالي: ${formatPrice(total)}`,
    `رقم التحويل إنستاباي: ${eventDetails.instapayHandle}`,
    "سأرسل سكرين شوت التحويل في هذه المحادثة للمراجعة.",
  ].join("\n");

  return `https://wa.me/${eventDetails.whatsappNumber}?text=${encodeURIComponent(message)}`;
}
