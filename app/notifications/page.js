"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { collection, doc, onSnapshot, orderBy, query, updateDoc, where } from "firebase/firestore";
import { auth, db, firebaseReady, serverTimestamp } from "@/src/lib/firebase";

export default function NotificationsPage() {
  const [user, setUser] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, setUser);
  }, []);

  useEffect(() => {
    if (!db || !user) return;
    const q = query(
      collection(db, "notifications"),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc")
    );

    return onSnapshot(
      q,
      (snapshot) => {
        setNotifications(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })));
      },
      (error) => {
        console.error("Notifications snapshot error:", error);
        setMessage("تعذر تحميل الإشعارات.");
      }
    );
  }, [user]);

  const stats = useMemo(() => {
    return {
      unread: notifications.filter((item) => !item.read).length,
      total: notifications.length,
    };
  }, [notifications]);

  async function markAllAsRead() {
    if (!db || !user) return;
    const unreadItems = notifications.filter((item) => !item.read);
    try {
      await Promise.all(
        unreadItems.map((item) =>
          updateDoc(doc(db, "notifications", item.id), {
            read: true,
            readAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        )
      );
      setMessage("تم تعليم الإشعارات كمقروءة.");
    } catch (error) {
      console.error("Mark notifications error:", error);
      setMessage("تعذر تحديث الإشعارات.");
    }
  }

  return (
    <main className="noxara-page min-h-screen px-4 py-8 text-white sm:px-5 sm:py-10" dir="rtl">
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <Link href="/" className="noxara-gradient-text text-2xl font-black tracking-[0.18em] sm:text-3xl sm:tracking-[0.24em]">
            NOXARA
          </Link>
          <div className="flex flex-wrap gap-2">
            <Link href="/my-tickets" className="noxara-surface rounded-xl px-4 py-2 font-black text-white">
              تذاكري
            </Link>
            <Link href="/profile" className="noxara-surface rounded-xl px-4 py-2 font-black text-white">
              البروفايل
            </Link>
          </div>
        </header>

        <section className="noxara-glass mt-10 rounded-[1.15rem] p-5 sm:p-6">
          <p className="noxara-section-kicker">LIVE ALERTS</p>
          <h1 className="mt-2 noxara-section-title">الإشعارات</h1>
          <p className="mt-3 max-w-2xl text-neutral-400">
            هنا هتلاقي إشعارات الطلب، الموافقة، والرفض أول بأول.
          </p>

          {!firebaseReady && <Alert text="أضف بيانات Firebase في .env.local لتشغيل النظام." />}
          {firebaseReady && !user && <Alert text="سجّل دخولك لعرض الإشعارات." />}

          {user && (
            <>
              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                <Stat label="الإشعارات" value={stats.total} />
                <Stat label="غير مقروء" value={stats.unread} />
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button type="button" className="noxara-cta rounded-xl px-5 py-3 font-black text-black" onClick={markAllAsRead}>
                  تعليم الكل كمقروء
                </button>
              </div>

              {message && <p className="mt-4 rounded-xl border border-[#20d7ff]/25 bg-[#20d7ff]/10 p-4 text-cyan-50">{message}</p>}

              <div className="mt-6 grid gap-4">
                {notifications.length === 0 ? (
                  <div className="rounded-[1.15rem] border border-white/10 bg-white/[0.045] p-5 text-neutral-300">
                    لا توجد إشعارات حتى الآن.
                  </div>
                ) : (
                  notifications.map((item) => (
                    <article
                      key={item.id}
                      className={`rounded-[1.15rem] border p-5 transition ${item.read ? "border-white/10 bg-white/[0.04]" : "border-[#20d7ff]/35 bg-[#20d7ff]/10 shadow-[0_0_34px_rgba(32,215,255,0.08)]"}`}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="text-xs font-black tracking-[0.28em] text-[#20d7ff]">{item.type || "UPDATE"}</p>
                          <h2 className="mt-2 text-2xl font-black">{item.title}</h2>
                          <p className="mt-2 text-neutral-200">{item.body}</p>
                        </div>
                        <span className={`inline-flex h-fit rounded-full px-3 py-1 text-xs font-black ${item.read ? "bg-white/10 text-white" : "bg-[#20d7ff] text-black"}`}>
                          {item.read ? "مقروء" : "جديد"}
                        </span>
                      </div>
                    </article>
                  ))
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

function Alert({ text }) {
  return <p className="mt-6 rounded-xl border border-[#20d7ff]/30 bg-[#20d7ff]/10 p-4 text-cyan-50">{text}</p>;
}

function Stat({ label, value }) {
  return (
    <div className="rounded-[1.15rem] border border-white/10 bg-white/[0.045] p-4">
      <p className="text-xs font-black text-[#20d7ff]">{label}</p>
      <p className="mt-1 text-2xl font-black">{value}</p>
    </div>
  );
}
