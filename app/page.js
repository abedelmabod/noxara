"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { collection, doc, onSnapshot, setDoc } from "firebase/firestore";
import { auth, db, firebaseReady, serverTimestamp } from "@/src/lib/firebase";
import {
  calculateDiscount,
  defaultTicketTypes,
  artistCards,
  entryRules,
  eventDetails,
  faqItems,
  formatPrice,
  getCoupon,
  makeWhatsappLink,
  refundTerms,
  ticketCategories,
} from "@/src/lib/tickets";

export default function HomePage() {
  const [user, setUser] = useState(null);
  const [ticketTypes, setTicketTypes] = useState([]);
  const [selectedTicketId, setSelectedTicketId] = useState(defaultTicketTypes[0].id);
  const [orders, setOrders] = useState([]);
  const [now, setNow] = useState(0);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    quantity: 1,
    attendees: [""],
    coupon: "",
  });
  const [status, setStatus] = useState("");
  const [lastOrder, setLastOrder] = useState(null);
  const revealRootRef = useRef(null);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, setUser);
  }, []);

  useEffect(() => {
    if (!db) return;
    return onSnapshot(collection(db, "orders"), (snapshot) => {
      setOrders(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })));
    });
  }, []);

  useEffect(() => {
    if (!db) return;
    return onSnapshot(collection(db, "ticketTypes"), (snapshot) => {
      setTicketTypes(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })));
    });
  }, []);

  const availableTicketTypes = ticketTypes.length
    ? ticketTypes
        .filter((ticket) => ticket.active !== false)
        .sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
    : defaultTicketTypes;

  const effectiveSelectedId = selectedTicketId || availableTicketTypes[0]?.id || "";
  const selectedTicket = availableTicketTypes.find((ticket) => ticket.id === effectiveSelectedId) || availableTicketTypes[0];

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const root = revealRootRef.current;
    if (!root) return;

    const items = root.querySelectorAll("[data-reveal]");
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.16,
        rootMargin: "0px 0px -8% 0px",
      }
    );

    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, []);

  const soldByCategory = useMemo(() => {
    return orders.reduce((totals, order) => {
      if (order.status !== "rejected") {
        totals[order.categoryId] = (totals[order.categoryId] || 0) + Number(order.quantity || 0);
      }
      return totals;
    }, {});
  }, [orders]);

  const subtotal = selectedTicket.price * Number(form.quantity || 1);
  const coupon = getCoupon(form.coupon);
  const discount = calculateDiscount(subtotal, form.coupon);
  const total = Math.max(0, subtotal - discount);
  const remaining = Math.max(0, selectedTicket.capacity - (soldByCategory[selectedTicket.id] || 0));
  const countdown = getCountdown(now);

  function updateQuantity(value) {
    const quantity = Math.max(1, Math.min(10, Number(value || 1)));
    setForm((current) => {
      const attendees = Array.from({ length: quantity }, (_, index) => current.attendees[index] || "");
      return { ...current, quantity, attendees };
    });
  }

  function updateAttendee(index, value) {
    setForm((current) => ({
      ...current,
      attendees: current.attendees.map((name, currentIndex) => (currentIndex === index ? value : name)),
    }));
  }

  async function submitOrder(event) {
    event.preventDefault();
    setStatus("");

    if (!firebaseReady) {
      setStatus("أضف بيانات Firebase في ملف .env.local أولا.");
      return;
    }

    if (!user) {
      setStatus("سجل دخولك أو أنشئ حساب قبل إرسال طلب الحجز.");
      return;
    }

    if (form.attendees.some((name) => !name.trim())) {
      setStatus("اكتب اسم كل حاضر عشان نطلع QR منفصل لكل تذكرة.");
      return;
    }

    if (remaining < Number(form.quantity)) {
      setStatus("عدد التذاكر المطلوب أكبر من المتاح حاليا في هذه الفئة.");
      return;
    }

    const orderRef = doc(collection(db, "orders"));
    setStatus("جاري إنشاء الطلب...");

    const order = {
      id: orderRef.id,
      userId: user.uid,
      userEmail: user.email,
      customerName: form.name,
      phone: form.phone,
      categoryId: selectedTicket.id,
      categoryTitle: selectedTicket.arabicTitle,
      quantity: Number(form.quantity),
      attendees: form.attendees.map((name) => name.trim()),
      unitPrice: selectedTicket.price,
      subtotal,
      couponCode: coupon ? coupon.code : "",
      discount,
      total,
      proofSentByWhatsapp: false,
      status: "pending",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      timeline: [
        { label: "تم إرسال الطلب", status: "done" },
        { label: "مراجعة التحويل", status: "active" },
        { label: "إصدار QR", status: "waiting" },
      ],
    };

    await setDoc(orderRef, order);
    setLastOrder(order);
    setStatus("تم إرسال الطلب. اضغط زر واتساب وابعت سكرين شوت التحويل بنفس رقم الطلب.");
  }

  return (
    <main ref={revealRootRef} className="noxara-page relative isolate min-h-screen text-white" dir="rtl">
      <div className="relative z-10">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#050509]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <Link href="/" className="group flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-lg border border-[#20d7ff]/40 bg-white/5 text-xl font-black text-[#f24aa7] shadow-[0_0_28px_rgba(32,215,255,0.18)] transition group-hover:scale-105">
              X
            </span>
            <span className="text-2xl font-black tracking-[0.24em]">NOXARA</span>
          </Link>
          <nav className="flex flex-wrap items-center justify-end gap-2 text-xs sm:text-sm">
            <NavLink href="/notifications">الإشعارات</NavLink>
            <NavLink href="/my-tickets">تذاكري</NavLink>
            <NavLink href="/profile">البروفايل</NavLink>
            <NavLink href="/admin">الأدمن</NavLink>
            <NavLink href="/gate">البوابة</NavLink>
            <Link className="noxara-cta rounded-xl px-4 py-2 font-black text-black" href="/login">
              {user ? "الحساب" : "دخول"}
            </Link>
          </nav>
        </div>
      </header>

      <section data-reveal className="scroll-reveal relative mx-auto grid max-w-7xl gap-10 px-5 py-14 lg:min-h-[calc(100vh-74px)] lg:grid-cols-[1fr_0.92fr] lg:items-center">
        <div className="relative z-10">
          <p className="pulse-ring mb-5 inline-flex rounded-full border border-[#20d7ff]/35 bg-[#20d7ff]/10 px-4 py-2 text-sm font-black text-[#bff4ff]">
            {eventDetails.title}
          </p>
          <h1 className="max-w-3xl text-4xl font-black leading-tight sm:text-5xl md:text-7xl">
            {eventDetails.artists.join(" و ")}
            <span className="noxara-gradient-text block">في بورسعيد</span>
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-neutral-300">
            {eventDetails.title} في {eventDetails.venue}. احجز تذكرتك، ادفع عن طريق إنستاباي،
            وابعت سكرين شوت الدفع على واتساب {eventDetails.whatsappDisplay}.
          </p>
          <Countdown countdown={countdown} />
          <div className="mt-8 flex flex-wrap gap-3">
            <a className="noxara-cta rounded-xl px-7 py-4 font-black text-black" href="#booking">
              احجز دلوقتي
            </a>
            <Link className="rounded-xl border border-white/12 bg-white/7 px-7 py-4 font-black text-white transition hover:-translate-y-1 hover:border-[#20d7ff]/60 hover:bg-white/10" href="/my-tickets">
              شوف تذاكرك
            </Link>
          </div>
          <div className="mt-9 grid gap-3 text-sm text-neutral-300 sm:grid-cols-2 lg:grid-cols-3">
            <Info label="المكان" value={eventDetails.venue} />
            <Info label="التاريخ" value={eventDetails.date} />
            <Info label="المعاد" value={eventDetails.time} />
            <Info label="الدريس كود" value={eventDetails.dressCode} />
            <Info label="العمر" value={eventDetails.ageRestriction} />
            <Info label="واتساب الدفع" value={eventDetails.whatsappDisplay} />
          </div>
        </div>

        <div className="float-slow noxara-3d-stage relative z-10">
          <div className="group light-sweep noxara-hero-frame relative overflow-hidden rounded-[1.15rem] p-3">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(32,215,255,0.12),transparent_40%),linear-gradient(180deg,rgba(255,255,255,0.02),rgba(0,0,0,0.1))]" />
            <div className="relative overflow-hidden rounded-xl border border-white/10 bg-black/45">
              <Image
                priority
                alt="NOXARA logo"
                className="aspect-square w-full object-cover opacity-95 transition duration-700 ease-out group-hover:scale-95 group-hover:opacity-10"
                height={900}
                src="/noxara-logo.jpg"
                width={900}
              />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-black/65 opacity-0 transition duration-700 ease-out group-hover:opacity-100">
                <div className="rounded-[1.35rem] border border-[#20d7ff]/30 bg-white p-4 shadow-[0_0_44px_rgba(32,215,255,0.16)]">
                  <QrPattern />
                </div>
                <div className="text-center">
                  <p className="noxara-section-kicker">SCAN TO ENTER</p>
                  <p className="mt-2 text-2xl font-black">QR Ticket Design</p>
                </div>
              </div>
            </div>
            <div className="noxara-hero-panel noxara-hero-panel--front noxara-3d-face p-4">
              <p className="noxara-section-kicker">OFFICIAL TICKETS</p>
              <p className="mt-1 text-2xl font-black">Hover to reveal QR</p>
            </div>
          </div>
        </div>
      </section>

      <section data-reveal className="scroll-reveal relative border-y border-white/10 bg-black/20 px-5 py-14">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8 flex flex-col justify-between gap-3 md:flex-row md:items-end">
            <div>
              <p className="noxara-section-kicker">TICKET ZONES</p>
              <h2 className="mt-2 noxara-section-title">اختار منطقتك</h2>
            </div>
            <p className="max-w-xl text-neutral-400">
              ريجيولر 600 جنيه، فان بيت 900 جنيه، VIP 1200 جنيه. ويمكن الحجز أونلاين أو من منافذ البيع.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {availableTicketTypes.map((ticket) => {
              const sold = soldByCategory[ticket.id] || 0;
              const ticketRemaining = Math.max(0, ticket.capacity - sold);
              return (
                <button
                  type="button"
                  key={ticket.id}
                  onClick={() => setSelectedTicketId(ticket.id)}
                  className={`noxara-card noxara-3d-card rounded-[1.15rem] border p-5 text-right ${
                    selectedTicket?.id === ticket.id
                      ? `${ticket.border} bg-white/12 shadow-[0_0_44px_rgba(242,74,167,0.18)]`
                      : "border-white/10 bg-white/[0.045] hover:border-white/25"
                  }`}
                >
                  <div className={`mb-5 h-1.5 rounded-full bg-gradient-to-l ${ticket.color}`} />
                  <h3 className="noxara-3d-face text-2xl font-black">{ticket.arabicTitle}</h3>
                  <p className="mt-1 text-sm text-neutral-400">{ticket.title}</p>
                  <p className="my-6 text-4xl font-black">{formatPrice(ticket.price)}</p>
                  <div className="mb-5 rounded-xl border border-white/10 bg-black/20 p-3">
                    <p className="text-xs font-black text-[#20d7ff]">المتاح الآن</p>
                    <p className="mt-1 text-2xl font-black">{ticketRemaining} / {ticket.capacity}</p>
                  </div>
                  <ul className="space-y-2.5 text-sm text-neutral-300">
                    {ticket.features.map((feature) => (
                      <li key={feature} className="flex items-center gap-2">
                        <span className="text-[#20d7ff]">✓</span>
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section data-reveal className="scroll-reveal mx-auto max-w-7xl px-5 py-14">
        <div className="mb-8 flex flex-col justify-between gap-3 md:flex-row md:items-end">
          <div>
            <p className="noxara-section-kicker">LINEUP</p>
            <h2 className="mt-2 noxara-section-title">نجوم ليلة المهرجان</h2>
          </div>
          {/* <p className="max-w-xl text-neutral-400">
            قسم الفنانين يعرض البوسترات الرسمية بنفس هوية NOXARA.
          </p> */}
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          {artistCards.map((artist) => (
            <article key={artist.name} className="noxara-card noxara-3d-card noxara-glass overflow-hidden rounded-[1.15rem]">
              <div className="relative min-h-[34rem]">
                <Image
                  alt={artist.name}
                  className="absolute inset-0 h-full w-full object-cover"
                  height={1400}
                  src={artist.posterSrc}
                  sizes="(max-width: 768px) 100vw, 50vw"
                  unoptimized
                  width={1100}
                />
                <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(5,5,9,0.1),rgba(5,5,9,0.18)_40%,rgba(5,5,9,0.92)_92%)]" />
                <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
                  <div className={`mb-4 h-1.5 rounded-full bg-gradient-to-l ${artist.gradient}`} />
                  <div className="noxara-3d-face rounded-[1.1rem] border border-white/10 bg-black/35 p-4 backdrop-blur-md">
                    <p className="text-xs font-black tracking-[0.32em] text-[#20d7ff]">{artist.role}</p>
                    <h3 className="mt-2 text-4xl font-black sm:text-5xl">{artist.name}</h3>
                    <p className="mt-3 max-w-md text-sm leading-7 text-white/85">{artist.note}</p>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section data-reveal className="scroll-reveal border-y border-white/10 bg-white/[0.035] px-5 py-10">
        <div className="mx-auto grid max-w-7xl gap-6 md:grid-cols-[0.8fr_1.2fr] md:items-center">
          <div>
            <p className="noxara-section-kicker">OFFLINE SALES</p>
            <h2 className="mt-2 noxara-section-title">منافذ البيع</h2>
            <p className="mt-3 text-neutral-400">تقدر تحجز أونلاين أو تشتري من منافذ البيع الرسمية في بورسعيد.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {eventDetails.salesOutlets.map((outlet) => (
              <div key={outlet} className="noxara-card noxara-3d-card rounded-[1.15rem] border border-white/10 bg-black/25 p-5">
                <p className="text-xs font-black text-[#20d7ff]">AUTHORIZED OUTLET</p>
                <h3 className="mt-2 text-2xl font-black">{outlet}</h3>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section data-reveal className="scroll-reveal mx-auto grid max-w-7xl gap-8 px-5 py-14 lg:grid-cols-[0.88fr_1.12fr]">
        <aside className="noxara-glass rounded-[1.15rem] p-6">
          <p className="noxara-section-kicker">ENTRY GUIDE</p>
          <h2 className="mt-2 noxara-section-title">تعليمات الدخول</h2>
          <ul className="mt-5 space-y-3 text-sm text-neutral-300">
            {entryRules.map((rule) => (
              <li key={rule} className="rounded-xl border border-white/10 bg-white/[0.045] p-3">✓ {rule}</li>
            ))}
          </ul>
          <div className="mt-6 space-y-4 text-neutral-300">
            <Info label="طريقة الدفع" value={eventDetails.paymentMethod} />
            <Info label="حساب إنستاباي" value={eventDetails.instapayHandle} />
            <Info label="إرسال السكرين شوت" value={`واتساب ${eventDetails.whatsappDisplay}`} />
            <Info label="منافذ البيع" value={eventDetails.salesOutlets.join("، ")} />
            <Info label="الفئة المختارة" value={selectedTicket.arabicTitle} />
            <Info label="الإجمالي بعد الخصم" value={formatPrice(total)} />
          </div>
          {eventDetails.instapayLink && (
            <a
              className="noxara-cta mt-4 block rounded-xl px-5 py-3 text-center font-black text-black"
              href={eventDetails.instapayLink}
              target="_blank"
              rel="noreferrer"
            >
              فتح إنستاباي
            </a>
          )}
          <a
            className="noxara-cta mt-6 block rounded-xl px-5 py-3 text-center font-black text-black"
            href={lastOrder ? makeWhatsappLink(lastOrder.id, lastOrder.categoryTitle, lastOrder.total) : makeWhatsappLink("اكتب رقم الطلب بعد الحجز", selectedTicket.arabicTitle, total)}
            target="_blank"
            rel="noreferrer"
          >
            افتح واتساب لإرسال سكرين التحويل
          </a>
        </aside>

        <form id="booking" onSubmit={submitOrder} className="noxara-glass rounded-[1.15rem] p-6">
          <p className="text-sm font-black text-[#f24aa7]">BOOK YOUR PASS</p>
          <h2 className="mt-2 noxara-section-title">طلب حجز تذكرة</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <Field label="الاسم بالكامل">
              <input required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="رقم واتساب">
              <input required className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="عدد التذاكر">
              <input required min="1" max="10" type="number" className="input" value={form.quantity} onChange={(e) => updateQuantity(e.target.value)} />
            </Field>
            <Field label="كود الخصم">
              <input className="input" placeholder="مثال: NOXARA10" value={form.coupon} onChange={(e) => setForm({ ...form, coupon: e.target.value })} />
            </Field>
          </div>

          <div className="mt-5 rounded-[1.15rem] border border-white/10 bg-black/20 p-4">
            <p className="mb-3 text-sm font-black text-[#20d7ff]">أسماء الحاضرين</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {form.attendees.map((attendee, index) => (
                <input key={index} required className="input" placeholder={`اسم الحاضر ${index + 1}`} value={attendee} onChange={(e) => updateAttendee(index, e.target.value)} />
              ))}
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Info label="قبل الخصم" value={formatPrice(subtotal)} />
            <Info label="الخصم" value={coupon ? `${coupon.label} - ${formatPrice(discount)}` : "لا يوجد"} />
            <Info label="المطلوب تحويله" value={formatPrice(total)} />
          </div>

          <div className="mt-5 rounded-[1.15rem] border border-[#20d7ff]/25 bg-[#20d7ff]/10 p-4 text-sm text-cyan-50">
            بعد ما تبعت الطلب، حول المبلغ عن طريق إنستاباي واضغط زر واتساب لإرسال سكرين شوت التحويل على رقم {eventDetails.whatsappDisplay}.
          </div>

          <button className="noxara-cta mt-6 w-full rounded-xl px-6 py-4 font-black text-black">
            إرسال الطلب للمراجعة
          </button>
          {status && <p className="mt-4 rounded-xl border border-[#20d7ff]/20 bg-[#20d7ff]/10 p-4 text-sm text-cyan-50">{status}</p>}
          {lastOrder && (
            <div className="mt-5 rounded-[1.15rem] border border-[#20d7ff]/30 bg-[#20d7ff]/10 p-5">
              <p className="text-sm font-black text-[#20d7ff]">تم إنشاء الطلب</p>
              <h3 className="mt-2 text-2xl font-black">رقم الطلب: {lastOrder.id}</h3>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <Info label="الفئة" value={lastOrder.categoryTitle} />
                <Info label="المبلغ" value={formatPrice(lastOrder.total)} />
                <Info label="واتساب" value={eventDetails.whatsappDisplay} />
              </div>
              <a className="noxara-cta mt-5 block rounded-xl px-5 py-3 text-center font-black text-black" href={makeWhatsappLink(lastOrder.id, lastOrder.categoryTitle, lastOrder.total)} target="_blank" rel="noreferrer">
                افتح واتساب وابعت سكرين التحويل
              </a>
            </div>
          )}
        </form>
      </section>

      <section data-reveal className="scroll-reveal mx-auto grid max-w-7xl gap-8 px-5 py-14 lg:grid-cols-2">
        <div className="noxara-glass rounded-[1.15rem] p-6">
          <p className="noxara-section-kicker">FAQ</p>
          <h2 className="mt-2 noxara-section-title">أسئلة شائعة</h2>
          <div className="mt-6 space-y-3">
            {faqItems.map((item) => (
              <details key={item.question} className="rounded-xl border border-white/10 bg-white/[0.045] p-4">
                <summary className="cursor-pointer font-black">{item.question}</summary>
                <p className="mt-3 text-sm leading-7 text-neutral-300">{item.answer}</p>
              </details>
            ))}
          </div>
        </div>

        <div className="noxara-glass rounded-[1.15rem] p-6">
          <p className="noxara-section-kicker">TERMS</p>
          <h2 className="mt-2 noxara-section-title">شروط مختصرة</h2>
          <ul className="mt-6 space-y-3 text-sm text-neutral-300">
            {refundTerms.map((term) => (
              <li key={term} className="rounded-xl border border-white/10 bg-white/[0.045] p-4">
                ✓ {term}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <footer data-reveal className="scroll-reveal border-t border-white/10 px-5 py-10">
        <div className="mx-auto max-w-7xl rounded-[1.15rem] border border-white/10 bg-white/[0.03] p-6">
          <div className="grid gap-8 md:grid-cols-[0.9fr_1.1fr] md:items-start">
            <div>
              <p className="noxara-gradient-text text-3xl font-black tracking-[0.24em]">NOXARA</p>
              <p className="mt-3 max-w-md text-neutral-400">
                {eventDetails.title} - {eventDetails.city}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Link className="noxara-cta rounded-xl px-4 py-2 font-black text-black" href="/login">
                  دخول الحساب
                </Link>
                <Link className="noxara-surface rounded-xl px-4 py-2 font-black text-white" href="/my-tickets">
                  تذاكري
                </Link>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <FooterInfo label="واتساب" value={eventDetails.whatsappDisplay} />
              <FooterInfo label="المكان" value={eventDetails.venue} />
              <FooterInfo label="الدريس كود" value={eventDetails.dressCode} />
              <FooterInfo label="منافذ البيع" value={eventDetails.salesOutlets.join("، ")} />
            </div>
          </div>
        </div>
      </footer>
      </div>
    </main>
  );
}

function getCountdown(now) {
  if (!now) return { days: 0, hours: 0, minutes: 0, seconds: 0 };
  const diff = Math.max(0, new Date(eventDetails.eventDateIso).getTime() - now);
  const day = 24 * 60 * 60 * 1000;
  const hour = 60 * 60 * 1000;
  const minute = 60 * 1000;
  return {
    days: Math.floor(diff / day),
    hours: Math.floor((diff % day) / hour),
    minutes: Math.floor((diff % hour) / minute),
    seconds: Math.floor((diff % minute) / 1000),
  };
}

function Countdown({ countdown }) {
  return (
    <div className="mt-8 grid max-w-2xl grid-cols-4 gap-3">
      <TimeBox label="يوم" value={countdown.days} />
      <TimeBox label="ساعة" value={countdown.hours} />
      <TimeBox label="دقيقة" value={countdown.minutes} />
      <TimeBox label="ثانية" value={countdown.seconds} />
    </div>
  );
}

function TimeBox({ label, value }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.055] p-4 text-center shadow-[0_0_34px_rgba(32,215,255,0.08)]">
      <p className="text-3xl font-black text-white">{String(value).padStart(2, "0")}</p>
      <p className="mt-1 text-xs font-black text-[#20d7ff]">{label}</p>
    </div>
  );
}

function NavLink({ href, children }) {
  return (
    <Link className="rounded-xl px-3 py-2 text-neutral-300 transition hover:bg-white/10 hover:text-white" href={href}>
      {children}
    </Link>
  );
}

function Info({ label, value }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.045] p-4 transition hover:border-[#20d7ff]/35 hover:bg-white/[0.07]">
      <p className="text-xs font-black text-[#20d7ff]">{label}</p>
      <p className="mt-1 text-sm font-bold text-neutral-100">{value}</p>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-black text-neutral-300">{label}</span>
      {children}
    </label>
  );
}

function FooterInfo({ label, value }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.045] p-4">
      <p className="text-xs font-black text-[#20d7ff]">{label}</p>
      <p className="mt-1 text-sm font-bold text-neutral-100">{value}</p>
    </div>
  );
}

function QrPattern() {
  const rows = [
    "1111111011101111111",
    "1000001000101000001",
    "1011101011101011101",
    "1011101010001011101",
    "1011101011101011101",
    "1000001000101000001",
    "1111111010101111111",
    "0000000010100000000",
    "1110111111111110111",
    "1000100000000001001",
    "1011101110111011101",
    "1000101000101001001",
    "1110111011101110111",
    "0000100000000001000",
    "1111111011101111111",
    "1000001000101000001",
    "1011101011101011101",
    "1011101000101011101",
    "1000001011101000001",
  ];

  return (
    <div className="grid gap-[2px] sm:gap-[3px]" style={{ gridTemplateColumns: "repeat(19, minmax(0, 1fr))" }} aria-hidden="true">
      {rows.flatMap((row, rowIndex) =>
        row.split("").map((cell, colIndex) => {
          const filled = cell === "1";
          const isCorner =
            (rowIndex < 7 && colIndex < 7) ||
            (rowIndex < 7 && colIndex > 11) ||
            (rowIndex > 11 && colIndex < 7);
          return (
            <span
              key={`${rowIndex}-${colIndex}`}
              className={`block aspect-square w-[0.56rem] rounded-[2px] sm:w-[0.68rem] ${filled ? "bg-black" : "bg-transparent"} ${isCorner ? "shadow-[0_0_0_1px_rgba(32,215,255,0.18)]" : ""}`}
            />
          );
        })
      )}
    </div>
  );
}
