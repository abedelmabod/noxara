"use client";

import QRCode from "qrcode";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { auth, db, firebaseReady } from "@/src/lib/firebase";
import { eventDetails, formatPrice } from "@/src/lib/tickets";

export default function MyTicketsPage() {
  const [user, setUser] = useState(null);
  const [orders, setOrders] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [qrImages, setQrImages] = useState({});

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, setUser);
  }, []);

  useEffect(() => {
    if (!db || !user) return;

    const ordersQuery = query(collection(db, "orders"), where("userId", "==", user.uid));
    const unsubscribeOrders = onSnapshot(ordersQuery, (snapshot) => {
      setOrders(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })));
    });

    const ticketsQuery = query(collection(db, "tickets"), where("userId", "==", user.uid));
    const unsubscribeTickets = onSnapshot(ticketsQuery, (snapshot) => {
      setTickets(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })));
    });

    return () => {
      unsubscribeOrders();
      unsubscribeTickets();
    };
  }, [user]);

  useEffect(() => {
    tickets
      .filter((ticket) => ticket.token && !qrImages[ticket.token])
      .forEach(async (ticket) => {
        const dataUrl = await QRCode.toDataURL(ticket.token, { margin: 1, width: 280 });
        setQrImages((current) => ({ ...current, [ticket.token]: dataUrl }));
      });
  }, [tickets, qrImages]);

  const stats = useMemo(() => {
    return {
      approved: tickets.filter((ticket) => ticket.status === "approved").length,
      used: tickets.filter((ticket) => ticket.status === "used").length,
      pending: orders.filter((order) => order.status === "pending").length,
      total: tickets.length,
    };
  }, [orders, tickets]);

  const latestTicket = tickets[0];

  return (
    <main className="noxara-page min-h-screen px-4 py-8 text-white sm:px-5 sm:py-10" dir="rtl">
      <div className="mx-auto max-w-7xl">
        <Header />

        {!firebaseReady && <Alert text="أضف بيانات Firebase في .env.local لتشغيل النظام." />}
        {!user && <Alert text="سجل دخولك لعرض الطلبات والتذاكر." />}

        {user && (
          <>
            <section className="noxara-glass mt-8 overflow-hidden rounded-[1.35rem] border border-white/10">
              <div className="grid gap-0 lg:grid-cols-[1.25fr_0.75fr]">
                <div className="p-5 sm:p-6 lg:p-8">
                  <p className="noxara-section-kicker">TICKET WALLET</p>
                  <h1 className="mt-2 noxara-section-title">تذاكري</h1>
                  <p className="mt-4 max-w-2xl text-base leading-7 text-neutral-300">
                    هنا ستجد كل الطلبات، حالة الموافقة، والتذاكر الإلكترونية الجاهزة للدخول في ليلة المهرجان.
                  </p>

                  <div className="mt-6 flex flex-wrap gap-3">
                    <Link href="/notifications" className="noxara-surface rounded-xl px-4 py-2 font-black text-white">
                      الإشعارات
                    </Link>
                    <Link href="/profile" className="noxara-surface rounded-xl px-4 py-2 font-black text-white">
                      الملف الشخصي
                    </Link>
                    <Link href="/gate" className="noxara-surface rounded-xl px-4 py-2 font-black text-white">
                      بوابة الفحص
                    </Link>
                  </div>
                </div>

                <div className="border-t border-white/10 bg-white/[0.035] p-5 sm:p-6 lg:border-t-0 lg:border-r lg:border-r-white/10 lg:p-8">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Stat label="إجمالي التذاكر" value={stats.total} />
                    <Stat label="طلبات قيد المراجعة" value={stats.pending} />
                    <Stat label="QR جاهز" value={stats.approved} />
                    <Stat label="تم استخدامه" value={stats.used} />
                  </div>

                  {latestTicket ? (
                    <div className="mt-4 rounded-[1.2rem] border border-[#20d7ff]/25 bg-[#20d7ff]/10 p-4">
                      <p className="text-xs font-black tracking-[0.28em] text-[#20d7ff]">LATEST PASS</p>
                      <p className="mt-2 text-lg font-black">{latestTicket.attendeeName}</p>
                      <p className="mt-1 text-sm text-cyan-50/85">
                        {latestTicket.categoryTitle || "تذكرة"} {latestTicket.serial ? `• ${maskSerial(latestTicket.serial)}` : ""}
                      </p>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-[1.2rem] border border-white/10 bg-white/[0.045] p-4 text-sm text-neutral-300">
                      لا توجد تذاكر بعد. سيتم عرضها هنا بعد الموافقة على الطلب.
                    </div>
                  )}
                </div>
              </div>
            </section>

            <section className="mt-8 grid gap-5">
              {orders.length === 0 ? (
                <div className="noxara-glass rounded-[1.2rem] p-6 text-neutral-300">
                  لا توجد طلبات حتى الآن.
                </div>
              ) : (
                orders.map((order) => {
                  const orderTickets = tickets.filter((ticket) => ticket.orderId === order.id);
                  return (
                    <article key={order.id} className="noxara-glass overflow-hidden rounded-[1.35rem] border border-white/10">
                      <div className="border-b border-white/10 bg-gradient-to-l from-[#f24aa7]/20 via-[#8d4cff]/20 to-[#20d7ff]/20 p-5 sm:p-6">
                        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                          <div className="max-w-3xl">
                            <p className="text-xs font-black tracking-[0.28em] text-[#20d7ff]">ORDER {order.id}</p>
                            <h2 className="mt-2 text-2xl font-black sm:text-3xl">{order.categoryTitle}</h2>
                            <p className="mt-3 text-sm leading-7 text-neutral-200">
                              {order.quantity} تذكرة - إجمالي {formatPrice(order.total)} - {eventDetails.title}
                            </p>
                          </div>
                          <Status status={order.status} />
                        </div>

                        <div className="mt-5 grid gap-3 sm:grid-cols-3">
                          <MiniInfo label="التاريخ" value={eventDetails.date} />
                          <MiniInfo label="الوقت" value="4:00 مساءً - فتح البوابات" />
                          <MiniInfo label="النوع" value={order.categoryTitle} />
                        </div>
                      </div>

                      <div className="p-5 sm:p-6">
                        <Timeline status={order.status} />

                        {order.status === "pending" && (
                          <p className="mt-4 rounded-[1.1rem] border border-white/10 bg-white/[0.04] p-4 text-sm text-neutral-300">
                            الطلب تحت مراجعة الأدمن بعد التأكد من التحويل.
                          </p>
                        )}

                        {order.status === "rejected" && (
                          <p className="mt-4 rounded-[1.1rem] border border-red-300/30 bg-red-300/10 p-4 text-sm text-red-100">
                            تم رفض الطلب. راجع بيانات التحويل أو تواصل مع الإدارة.
                          </p>
                        )}

                        {orderTickets.length > 0 && (
                          <div className="mt-6 grid gap-4 xl:grid-cols-2">
                            {orderTickets.map((ticket) => (
                              <TicketPass key={ticket.id} ticket={ticket} qr={qrImages[ticket.token]} />
                            ))}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}

function Header() {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <Link
        href="/"
        className="noxara-gradient-text text-2xl font-black tracking-[0.18em] sm:text-3xl sm:tracking-[0.24em]"
      >
        NOXARA
      </Link>
      <div className="flex flex-wrap gap-2">
        <Link href="/notifications" className="noxara-surface rounded-xl px-4 py-2 font-black text-white">
          الإشعارات
        </Link>
        <Link href="/login" className="noxara-cta rounded-xl px-4 py-2 text-center font-black text-black">
          الحساب
        </Link>
      </div>
    </header>
  );
}

function TicketPass({ ticket, qr }) {
  return (
    <div className="overflow-hidden rounded-[1.25rem] border border-white/10 bg-black/35 shadow-[0_24px_60px_rgba(0,0,0,0.32)]">
      <div className="border-b border-white/10 bg-gradient-to-l from-[#f24aa7]/35 via-[#8d4cff]/30 to-[#20d7ff]/25 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-black tracking-[0.32em] text-[#20d7ff]">NOXARA PASS</p>
          <span className="rounded-full bg-black/30 px-3 py-1 text-[11px] font-black text-white">
            {ticket.status === "used" ? "USED" : "ACTIVE"}
          </span>
        </div>
        <h3 className="mt-2 text-2xl font-black">{ticket.attendeeName}</h3>
        <p className="mt-1 text-sm text-neutral-200">
          {ticket.categoryTitle} - {eventDetails.date}
        </p>
      </div>

      <div className="grid gap-4 p-4 sm:grid-cols-[1fr_220px]">
        <div className="grid gap-3 text-sm">
          <Info label="الحالة" value={ticket.status === "used" ? "تم استخدام QR" : "جاهز للدخول"} />
          <Info label="رقم التذكرة" value={ticket.id} />
          <Info label="السيريال" value={ticket.serial ? maskSerial(ticket.serial) : "تذكرة إلكترونية"} />
          <Info label="الاسم في التذكرة" value={ticket.attendeeName} />
        </div>

        <div className="rounded-[1.1rem] border border-white/10 bg-white p-4 text-center text-black">
          <p className="text-xs font-black tracking-[0.28em] text-neutral-500">SCAN QR</p>
          <div className="mt-3 flex items-center justify-center">
            {qr ? (
              <Image alt="QR ticket" className="h-44 w-44 rounded-xl" height={220} src={qr} unoptimized width={220} />
            ) : (
              <div className="flex h-44 w-44 items-center justify-center rounded-xl border border-dashed border-neutral-300 text-sm font-black text-neutral-500">
                QR
              </div>
            )}
          </div>
          <p className="mt-3 text-xs font-black text-neutral-600">
            {ticket.status === "used" ? "SCAN ALREADY DONE" : "ONE TIME ENTRY"}
          </p>
        </div>
      </div>
    </div>
  );
}

function Timeline({ status }) {
  const steps = [
    { id: "submitted", label: "تم إرسال الطلب", done: true },
    { id: "review", label: status === "rejected" ? "تم رفض التحويل" : "مراجعة التحويل", done: status !== "pending" },
    { id: "qr", label: "QR جاهز", done: status === "approved" || status === "used" },
  ];

  return (
    <div className="grid gap-3 md:grid-cols-3">
      {steps.map((step) => (
        <div
          key={step.id}
          className={`rounded-[1.1rem] border p-4 text-sm font-black transition ${
            step.done ? "border-[#20d7ff]/35 bg-[#20d7ff]/10 text-cyan-50" : "border-white/10 bg-white/[0.04] text-neutral-400"
          }`}
        >
          {step.done ? "✓ " : "• "}
          {step.label}
        </div>
      ))}
    </div>
  );
}

function Alert({ text }) {
  return <p className="mt-8 rounded-[1.1rem] border border-[#20d7ff]/30 bg-[#20d7ff]/10 p-4 text-cyan-50">{text}</p>;
}

function Stat({ label, value }) {
  return (
    <div className="rounded-[1.1rem] border border-white/10 bg-white/[0.045] p-4">
      <p className="text-xs font-black text-[#20d7ff]">{label}</p>
      <p className="mt-1 text-2xl font-black">{value}</p>
    </div>
  );
}

function MiniInfo({ label, value }) {
  return (
    <div className="rounded-[1.05rem] border border-white/10 bg-white/[0.04] p-3">
      <p className="text-xs font-black text-[#20d7ff]">{label}</p>
      <p className="mt-1 text-sm font-bold text-neutral-100">{value}</p>
    </div>
  );
}

function Info({ label, value }) {
  return (
    <div className="rounded-[1.05rem] border border-white/10 bg-white/[0.045] p-3">
      <p className="text-xs font-black text-[#20d7ff]">{label}</p>
      <p className="mt-1 break-words font-bold text-neutral-100">{value}</p>
    </div>
  );
}

function Status({ status }) {
  const labels = {
    pending: "قيد المراجعة",
    approved: "تمت الموافقة",
    rejected: "مرفوض",
    used: "تم استخدام QR",
  };
  return <p className="inline-flex h-fit rounded-full bg-white/10 px-4 py-2 text-sm font-bold">{labels[status] || status}</p>;
}

function maskSerial(serial) {
  const value = String(serial || "");
  if (value.length <= 4) return "****";
  return `${"*".repeat(Math.max(4, value.length - 4))}${value.slice(-4)}`;
}
