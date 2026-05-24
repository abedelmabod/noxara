"use client";

import Link from "next/link";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { collection, doc, getDoc, getDocs, limit, query, updateDoc, where, writeBatch } from "firebase/firestore";
import { auth, db, firebaseReady, listFromEnv, serverTimestamp } from "@/src/lib/firebase";

export default function GatePage() {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState("");
  const [serial, setSerial] = useState("");
  const [paperSerial, setPaperSerial] = useState("");
  const [result, setResult] = useState(null);
  const [cameraMessage, setCameraMessage] = useState("");
  const [activeMode, setActiveMode] = useState("qr");
  const videoRef = useRef(null);
  const scannerControlsRef = useRef(null);

  const gateEmails = useMemo(() => {
    const admins = listFromEnv(process.env.NEXT_PUBLIC_ADMIN_EMAILS);
    const gates = listFromEnv(process.env.NEXT_PUBLIC_GATE_EMAILS);
    return [...new Set([...admins, ...gates])];
  }, []);
  const canScan = Boolean(user?.email) && gateEmails.includes(user.email.toLowerCase());

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, setUser);
  }, []);

  useEffect(() => {
    return () => stopScanner();
  }, []);

  function stopScanner() {
    scannerControlsRef.current?.stop?.();
    scannerControlsRef.current = null;
    const stream = videoRef.current?.srcObject;
    if (stream?.getTracks) {
      stream.getTracks().forEach((track) => track.stop());
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }

  function playTone(type) {
    try {
      const context = new AudioContext();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.frequency.value = type === "good" ? 880 : 180;
      gain.gain.value = 0.05;
      oscillator.start();
      oscillator.stop(context.currentTime + 0.18);
    } catch {
      // Sound feedback is optional.
    }
  }

  async function verifyTicket(rawToken = token, rawSerial = serial) {
    const cleanToken = rawToken.trim();
    const cleanSerial = normalizeSerial(rawSerial);
    if (!cleanToken) return;

    setResult({ type: "loading", title: "جارى الفحص", text: "يتم التحقق من QR الإلكتروني..." });
    const ticketQuery = query(collection(db, "tickets"), where("token", "==", cleanToken), limit(1));
    const snapshot = await getDocs(ticketQuery);

    if (snapshot.empty) {
      playTone("bad");
      setResult({ type: "bad", title: "QR غير صحيح", text: "هذا الكود غير موجود في النظام." });
      return;
    }

    const ticketDoc = snapshot.docs[0];
    const ticket = ticketDoc.data();

    if (cleanSerial && ticket.serial && normalizeSerial(ticket.serial) !== cleanSerial) {
      playTone("bad");
      setResult({
        type: "bad",
        title: "السيريال غير مطابق",
        text: "الـ QR صحيح لكن السيريال المطبوع لا يطابق هذه التذكرة.",
      });
      return;
    }

    if (ticket.status === "used" || ticket.usedAt) {
      playTone("bad");
      setResult({
        type: "bad",
        title: "تم استخدام التذكرة",
        text: `${ticket.attendeeName} - ${ticket.categoryTitle} تم تسجيل دخوله من قبل.`,
      });
      return;
    }

    if (ticket.status !== "approved") {
      playTone("bad");
      setResult({ type: "bad", title: "التذكرة غير مفعلة", text: "هذا الـ QR لم يحصل على موافقة الأدمن بعد." });
      return;
    }

    const batch = writeBatch(db);
    batch.update(ticketDoc.ref, {
      status: "used",
      usedAt: serverTimestamp(),
      usedBy: user.email,
      updatedAt: serverTimestamp(),
    });
    if (ticket.serialId) {
      batch.update(doc(db, "serials", ticket.serialId), {
        status: "used",
        usedAt: serverTimestamp(),
        usedBy: user.email,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    playTone("good");
    setToken("");
    setSerial("");
    setResult({
      type: "good",
      title: "دخول مسموح",
      text: `${ticket.attendeeName} - ${ticket.categoryTitle} - Serial ${ticket.serial}`,
    });
  }

  async function verifyPaperSerial(rawSerial = paperSerial) {
    const cleanSerial = normalizeSerial(rawSerial);
    if (!cleanSerial) {
      setResult({ type: "loading", title: "السيريال مطلوب", text: "اكتب أو اسكان السيريال المطبوع على التذكرة." });
      return;
    }

    setResult({ type: "loading", title: "جارى فحص السيريال", text: "يتم البحث عن السيريال في قاعدة البيانات..." });
    const serialRef = doc(db, "serials", cleanSerial);
    const serialSnapshot = await getDoc(serialRef);

    if (!serialSnapshot.exists()) {
      playTone("bad");
      setResult({ type: "bad", title: "سيريال غير موجود", text: `السيريال ${cleanSerial} غير موجود في قاعدة البيانات.` });
      return;
    }

    const serialData = serialSnapshot.data();
    if (serialData.status === "used" || serialData.usedAt) {
      playTone("bad");
      setResult({
        type: "bad",
        title: "السيريال مستخدم قبل كده",
        text: `${cleanSerial} تم تسجيل دخوله من قبل.`,
      });
      return;
    }

    if (serialData.status === "blocked") {
      playTone("bad");
      setResult({ type: "bad", title: "السيريال موقوف", text: `${cleanSerial} موجود لكنه موقوف من الإدارة.` });
      return;
    }

    await updateDoc(serialRef, {
      status: "used",
      usedAt: serverTimestamp(),
      usedBy: user.email,
      updatedAt: serverTimestamp(),
    });

    playTone("good");
    setPaperSerial("");
    setResult({
      type: "good",
      title: "سيريال صحيح",
      text: `${cleanSerial} - تذكرة ورقية - دخول مسموح`,
    });
  }

  async function startPaperSerialCamera() {
    setActiveMode("paper");
    setCameraMessage("");
    await scanWithCamera(async (value) => {
      setPaperSerial(value);
      await verifyPaperSerial(value);
    });
  }

  async function startCamera() {
    setActiveMode("qr");
    setCameraMessage("");
    await scanWithCamera(async (value) => {
      setToken(value);
      await verifyTicket(value, serial);
    });
  }

  async function scanWithCamera(onValue) {
    if (!videoRef.current) return;

    try {
      stopScanner();
      setCameraMessage("جارى تشغيل الكاميرا...");
      const reader = new BrowserMultiFormatReader();
      scannerControlsRef.current = await reader.decodeFromVideoDevice(undefined, videoRef.current, async (scanResult) => {
        const value = scanResult?.getText?.();
        if (!value) return;
        stopScanner();
        setCameraMessage("");
        await onValue(value);
      });
    } catch (error) {
      setCameraMessage("تعذر تشغيل الكاميرا. تأكد من السماح للمتصفح باستخدام الكاميرا أو اكتب الكود يدويًا.");
      console.error(error);
    }
  }

  return (
    <main className="noxara-page min-h-screen px-4 py-8 text-white sm:px-5 sm:py-10" dir="rtl">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href="/"
            className="noxara-gradient-text text-2xl font-black tracking-[0.18em] sm:text-3xl sm:tracking-[0.24em]"
          >
            NOXARA
          </Link>
          <Link href="/login" className="noxara-cta rounded-xl px-4 py-2 text-center font-black text-black">
            دخول الفريق
          </Link>
        </header>

        <section className="noxara-glass mt-10 overflow-hidden rounded-[1.35rem] border border-white/10">
          <div className="border-b border-white/10 bg-gradient-to-l from-[#f24aa7]/15 via-[#8d4cff]/15 to-[#20d7ff]/15 p-5 sm:p-6">
            <p className="noxara-section-kicker">GATE ACCESS</p>
            <h1 className="mt-2 noxara-section-title">بوابة الدخول</h1>
            <p className="mt-3 max-w-3xl text-neutral-300">
              فحص سريع وواضح لتذاكر QR أو السيريال المطبوع. النتيجة تظهر فورًا أمام فرد البوابة بشكل واضح.
            </p>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <ModeCard
                active={activeMode === "qr"}
                title="فحص QR"
                desc="للتذاكر الإلكترونية."
                onClick={() => {
                  setActiveMode("qr");
                  stopScanner();
                }}
              />
              <ModeCard
                active={activeMode === "paper"}
                title="فحص السيريال"
                desc="للتذاكر الورقية."
                onClick={() => {
                  setActiveMode("paper");
                  stopScanner();
                }}
              />
              <ModeCard
                active={activeMode === "manual"}
                title="إدخال يدوي"
                desc="لو الكاميرا غير متاحة."
                onClick={() => {
                  setActiveMode("manual");
                  stopScanner();
                }}
              />
            </div>
          </div>

          <div className="p-5 sm:p-6">
            {!firebaseReady && <Alert text="أضف بيانات Firebase في .env.local لتشغيل النظام." />}
            {firebaseReady && !user && <Alert text="سجل دخولك بحساب فريق البوابة." />}
            {user && !canScan && <Alert text="هذا الحساب ليس ضمن فريق البوابة." />}

            {canScan && (
              <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
                <div className="space-y-6">
                  <div className="rounded-[1.25rem] border border-white/10 bg-black/35 p-4">
                    <video
                      ref={videoRef}
                      className="aspect-video w-full rounded-[1.1rem] border border-white/10 bg-black object-cover"
                      muted
                      playsInline
                    />
                    {cameraMessage && <p className="mt-4 rounded-[1rem] border border-[#20d7ff]/30 bg-[#20d7ff]/10 p-4 text-sm text-cyan-50">{cameraMessage}</p>}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className={`rounded-[1.2rem] border p-4 ${activeMode === "qr" ? "border-[#20d7ff]/35 bg-[#20d7ff]/10" : "border-white/10 bg-white/[0.04]"}`}>
                      <h2 className="text-2xl font-black">فحص QR إلكتروني</h2>
                      <p className="mt-2 text-sm text-neutral-300">للتذاكر الصادرة من الموقع. الفحص يتم مرة واحدة فقط.</p>
                      <button className="noxara-cta mt-4 w-full rounded-xl px-5 py-3 font-black text-black" onClick={startCamera}>
                        تشغيل كاميرا QR
                      </button>
                    </div>

                    <div className={`rounded-[1.2rem] border p-4 ${activeMode === "paper" ? "border-[#20d7ff]/35 bg-[#20d7ff]/10" : "border-white/10 bg-white/[0.04]"}`}>
                      <h2 className="text-2xl font-black">فحص السيريال الورقي</h2>
                      <p className="mt-2 text-sm text-neutral-300">استعمله مع التذاكر المطبوعة ذات السيريال العشوائي.</p>
                      <button className="noxara-surface mt-4 w-full rounded-xl px-5 py-3 font-black text-white" onClick={startPaperSerialCamera}>
                        اسكان السيريال
                      </button>
                    </div>
                  </div>

                  <div className="rounded-[1.25rem] border border-white/10 bg-white/[0.04] p-4">
                    <h2 className="text-2xl font-black">فحص يدوي سريع</h2>
                    <p className="mt-2 text-sm text-neutral-400">اكتب الكود أو السيريال يدويًا لو الكاميرا غير مدعومة.</p>

                    {activeMode === "manual" ? (
                      <div className="mt-4 grid gap-4">
                        <form
                          className="grid gap-3 sm:grid-cols-[1fr_auto]"
                          onSubmit={(event) => {
                            event.preventDefault();
                            verifyPaperSerial();
                          }}
                        >
                          <input
                            className="input"
                            placeholder="السيريال المطبوع على التذكرة"
                            value={paperSerial}
                            onChange={(event) => setPaperSerial(event.target.value)}
                          />
                          <button className="noxara-cta rounded-xl px-6 py-3 font-black text-black">فحص السيريال</button>
                        </form>

                        <form
                          className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"
                          onSubmit={(event) => {
                            event.preventDefault();
                            verifyTicket();
                          }}
                        >
                          <input className="input" placeholder="كود QR الإلكتروني" value={token} onChange={(event) => setToken(event.target.value)} />
                          <input className="input" placeholder="سيريال اختياري للمطابقة" value={serial} onChange={(event) => setSerial(event.target.value)} />
                          <button className="noxara-cta rounded-xl px-6 py-3 font-black text-black">فحص QR</button>
                        </form>
                      </div>
                    ) : (
                      <p className="mt-4 rounded-[1rem] border border-white/10 bg-white/[0.03] p-4 text-sm text-neutral-300">
                        استخدم الأزرار أعلاه أو افتح وضع الإدخال اليدوي لو أردت كتابة الكود مباشرة.
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="rounded-[1.25rem] border border-white/10 bg-white/[0.04] p-4">
                    <p className="text-xs font-black tracking-[0.28em] text-[#20d7ff]">STATUS BOARD</p>
                    <h2 className="mt-2 text-2xl font-black">نتيجة الفحص</h2>
                    <p className="mt-2 text-sm text-neutral-400">سيظهر هنا آخر رد من النظام بعد كل عملية مسح أو إدخال.</p>
                  </div>

                  {result ? (
                    <section
                      className={`rounded-[1.25rem] border p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.25)] ${
                        result.type === "good"
                          ? "border-[#20d7ff]/45 bg-[#20d7ff]/10"
                          : result.type === "bad"
                            ? "border-red-300/40 bg-red-300/10"
                            : "border-white/10 bg-white/10"
                      }`}
                    >
                      <p className="text-6xl font-black">{result.type === "good" ? "✓" : result.type === "bad" ? "×" : "..."}</p>
                      <h3 className="mt-3 text-3xl font-black">{result.title}</h3>
                      <p className="mt-3 text-neutral-200">{result.text}</p>
                    </section>
                  ) : (
                    <div className="rounded-[1.25rem] border border-white/10 bg-white/[0.04] p-5 text-neutral-300">
                      لا توجد نتيجة بعد. جرّب مسح QR أو السيريال الآن.
                    </div>
                  )}

                  <div className="rounded-[1.25rem] border border-white/10 bg-white/[0.04] p-5 text-sm text-neutral-300">
                    <p className="font-black text-[#20d7ff]">ملاحظة تشغيل</p>
                    <p className="mt-2 leading-7">
                      السيريال الورقي منفصل عن QR الإلكتروني، وكل تذكرة تُعلَّم كمستخدمة بعد أول دخول فقط.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

function ModeCard({ active, title, desc, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-[1.1rem] border p-4 text-right text-white transition ${
        active ? "border-[#20d7ff]/45 bg-[#20d7ff]/12 shadow-[0_0_0_1px_rgba(32,215,255,0.12)]" : "border-white/10 bg-white/[0.035] hover:border-white/20"
      }`}
    >
      <p className="text-lg font-black">{title}</p>
      <p className="mt-1 text-sm text-neutral-300">{desc}</p>
    </button>
  );
}

function Alert({ text }) {
  return <p className="mt-6 rounded-[1.1rem] border border-[#20d7ff]/30 bg-[#20d7ff]/10 p-4 text-cyan-50">{text}</p>;
}

function normalizeSerial(value) {
  return String(value || "").trim().toUpperCase().replace(/\s+/g, "");
}
