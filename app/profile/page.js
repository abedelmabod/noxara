"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { auth, db, firebaseReady } from "@/src/lib/firebase";
import { enablePushNotifications } from "@/src/lib/push-notifications";
import { formatPrice } from "@/src/lib/tickets";

export default function ProfilePage() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [orders, setOrders] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [activeTab, setActiveTab] = useState("tickets");
  const [pushState, setPushState] = useState("");

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, setUser);
  }, []);

  useEffect(() => {
    if (!db || !user) return;
    const unsubscribeProfile = onSnapshot(doc(db, "users", user.uid), (snapshot) => {
      setProfile(snapshot.exists() ? snapshot.data() : null);
    });
    const unsubscribeOrders = onSnapshot(query(collection(db, "orders"), where("userId", "==", user.uid)), (snapshot) => {
      setOrders(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })));
    });
    const unsubscribeTickets = onSnapshot(query(collection(db, "tickets"), where("userId", "==", user.uid)), (snapshot) => {
      setTickets(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })));
    });
    return () => {
      unsubscribeProfile();
      unsubscribeOrders();
      unsubscribeTickets();
    };
  }, [user]);

  const stats = useMemo(() => {
    const spent = orders
      .filter((order) => order.status === "approved")
      .reduce((sum, order) => sum + Number(order.total || 0), 0);
    return {
      orders: orders.length,
      pending: orders.filter((order) => order.status === "pending").length,
      tickets: tickets.length,
      used: tickets.filter((ticket) => ticket.status === "used").length,
      spent,
    };
  }, [orders, tickets]);

  const pushEnabled = Boolean(profile?.pushToken);

  async function handleEnablePush() {
    if (!user) return;
    setPushState("جارٍ تفعيل الإشعارات الفورية...");
    const result = await enablePushNotifications(user);
    setPushState(result.ok ? "تم تفعيل الإشعارات الفورية بنجاح." : result.message || "تعذر تفعيل الإشعارات.");
  }

  return (
    <main className="noxara-page min-h-screen px-4 py-8 text-white sm:px-5 sm:py-10" dir="rtl">
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <Link href="/" className="noxara-gradient-text text-2xl font-black tracking-[0.18em] sm:text-3xl sm:tracking-[0.24em]">
            NOXARA
          </Link>
          <div className="flex flex-wrap gap-2">
            <Link href="/notifications" className="noxara-surface rounded-xl px-4 py-2 text-center font-black text-white">
              الإشعارات
            </Link>
            <Link href="/my-tickets" className="noxara-cta rounded-xl px-4 py-2 text-center font-black text-black">
              تذاكري
            </Link>
          </div>
        </header>

        {!firebaseReady && <Alert text="أضف بيانات Firebase في .env.local لتشغيل النظام." />}
        {firebaseReady && !user && <Alert text="سجل دخولك لعرض البروفايل." />}

        {user && (
          <section className="noxara-glass mt-10 rounded-[1.15rem] p-5 sm:p-6">
            <p className="noxara-section-kicker">PROFILE</p>
            <h1 className="mt-2 noxara-section-title">{profile?.fullName || "حسابك في NOXARA"}</h1>
            <div className="mt-5 grid gap-3 md:grid-cols-3">
              <Info label="البريد الإلكتروني" value={user.email} />
              <Info label="رقم الهاتف" value={profile?.phone || "غير مسجل"} />
              <Info label="نوع الحساب" value={profile?.role || "customer"} />
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-5">
              <Stat label="الطلبات" value={stats.orders} />
              <Stat label="قيد المراجعة" value={stats.pending} />
              <Stat label="QR صادر" value={stats.tickets} />
              <Stat label="QR مستخدم" value={stats.used} />
              <Stat label="إجمالي مدفوع" value={formatPrice(stats.spent)} />
            </div>

            <div className="mt-6 rounded-[1.15rem] border border-white/10 bg-white/[0.045] p-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-black tracking-[0.28em] text-[#20d7ff]">PUSH NOTIFICATIONS</p>
                  <h2 className="mt-2 text-2xl font-black">الإشعارات الفورية</h2>
                  <p className="mt-2 text-sm text-neutral-300">
                    {pushEnabled ? "التفعيل شغال على هذا الحساب." : "فعّلها علشان توصلك الموافقة والرفض مباشرة على الجهاز."}
                  </p>
                </div>
                <button type="button" className="noxara-cta rounded-xl px-5 py-3 font-black text-black" onClick={handleEnablePush}>
                  {pushEnabled ? "إعادة ربط الجهاز" : "تفعيل الإشعارات"}
                </button>
              </div>
              {pushState && <p className="mt-4 rounded-xl border border-[#20d7ff]/25 bg-[#20d7ff]/10 p-4 text-cyan-50">{pushState}</p>}
            </div>

            <div className="mt-8 flex flex-wrap gap-2">
              <TabButton active={activeTab === "tickets"} onClick={() => setActiveTab("tickets")}>التذاكر</TabButton>
              <TabButton active={activeTab === "orders"} onClick={() => setActiveTab("orders")}>الطلبات</TabButton>
              <TabButton active={activeTab === "account"} onClick={() => setActiveTab("account")}>البيانات</TabButton>
            </div>

            {activeTab === "account" && (
              <div className="mt-6 grid gap-4 md:grid-cols-3">
                <Info label="الاسم الكامل" value={profile?.fullName || "-"} />
                <Info label="رقم الهاتف" value={profile?.phone || "-"} />
                <Info label="البريد" value={user.email} />
              </div>
            )}

            {activeTab === "orders" && (
              <div className="mt-6 grid gap-4">
                {orders.map((order) => (
                  <div key={order.id} className="rounded-2xl border border-white/10 bg-white/[0.045] p-4">
                    <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
                      <div>
                        <p className="text-sm font-bold text-neutral-500">#{order.id}</p>
                        <h3 className="mt-1 text-xl font-black">{order.categoryTitle}</h3>
                        <p className="mt-1 text-neutral-300">{order.quantity} تذكرة - {formatPrice(order.total)}</p>
                      </div>
                      <Status status={order.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "tickets" && (
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {tickets.map((ticket) => (
                  <div key={ticket.id} className="rounded-2xl border border-white/10 bg-white/[0.045] p-4">
                    <p className="text-sm font-black text-[#20d7ff]">{ticket.categoryTitle}</p>
                    <h3 className="mt-2 text-2xl font-black">{ticket.attendeeName}</h3>
                    <p className="mt-2 text-sm text-neutral-300">الحالة: {ticket.status === "used" ? "مستخدم" : "جاهز للدخول"}</p>
                    <Link className="noxara-cta mt-4 inline-block rounded-xl px-4 py-2 font-black text-black" href="/my-tickets">
                      عرض QR
                    </Link>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-8 flex flex-wrap gap-3">
              <Link className="noxara-cta rounded-xl px-5 py-3 font-black text-black" href="/my-tickets">
                عرض التذاكر
              </Link>
              <Link className="rounded-xl border border-white/10 px-5 py-3 font-black text-white transition hover:-translate-y-1 hover:border-[#20d7ff]/40" href="/">
                حجز جديد
              </Link>
              <button className="rounded-xl border border-red-300/25 px-5 py-3 font-black text-red-100 transition hover:-translate-y-1 hover:bg-red-400/10" onClick={() => signOut(auth)}>
                تسجيل الخروج
              </button>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

function Alert({ text }) {
  return <p className="mt-8 rounded-xl border border-[#20d7ff]/30 bg-[#20d7ff]/10 p-4 text-cyan-50">{text}</p>;
}

function Stat({ label, value }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.045] p-4">
      <p className="text-xs font-black text-[#20d7ff]">{label}</p>
      <p className="mt-2 text-2xl font-black">{value}</p>
    </div>
  );
}

function Info({ label, value }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.045] p-4">
      <p className="text-xs font-black text-[#20d7ff]">{label}</p>
      <p className="mt-2 font-bold text-neutral-100">{value}</p>
    </div>
  );
}

function TabButton({ active, children, onClick }) {
  return (
    <button
      className={`rounded-xl px-4 py-2 text-sm font-black transition ${active ? "bg-[#20d7ff] text-black" : "border border-white/10 bg-white/[0.045] text-white hover:-translate-y-1"}`}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function Status({ status }) {
  const labels = {
    pending: "قيد المراجعة",
    approved: "موافق عليه",
    rejected: "مرفوض",
    used: "مستخدم",
  };
  return <span className="inline-flex rounded-full bg-white/10 px-3 py-1 text-xs font-black">{labels[status] || status}</span>;
}
