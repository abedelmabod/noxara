"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { useRouter } from "next/navigation";
import { auth, db, firebaseReady } from "@/src/lib/firebase";

export default function AuthPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [user, setUser] = useState(null);
  const [userRole, setUserRole] = useState("customer");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const router = useRouter();

  const getEmailRole = useCallback((currentUser) => {
    const email = currentUser?.email?.toLowerCase() || "";
    const adminEmails = process.env.NEXT_PUBLIC_ADMIN_EMAILS
      ? process.env.NEXT_PUBLIC_ADMIN_EMAILS.split(",").map((item) =>
          item.trim().toLowerCase()
        )
      : [];
    const adminUids = process.env.NEXT_PUBLIC_ADMIN_UIDS
      ? process.env.NEXT_PUBLIC_ADMIN_UIDS.split(",").map((item) =>
          item.trim()
        )
      : [];

    const gateEmails = process.env.NEXT_PUBLIC_GATE_EMAILS
      ? process.env.NEXT_PUBLIC_GATE_EMAILS.split(",").map((item) =>
          item.trim().toLowerCase()
        )
      : [];

    if (adminUids.includes(currentUser?.uid)) return "admin";
    if (adminEmails.includes(email)) return "admin";
    if (gateEmails.includes(email)) return "gate";
    return null;
  }, []);

  const getUserRole = useCallback(async (currentUser) => {
    if (!currentUser || !db) return "customer";

    try {
      const emailRole = getEmailRole(currentUser);
      if (emailRole) return emailRole;

      const roleRef = doc(db, "roles", currentUser.uid);
      const roleSnap = await getDoc(roleRef);

      if (roleSnap.exists()) {
        const role = roleSnap.data()?.role;

        if (role === "admin") return "admin";
        if (role === "gate") return "gate";
      }

      return "customer";
    } catch (error) {
      console.error("Error getting user role:", error);
      return getEmailRole(currentUser) || "customer";
    }
  }, [getEmailRole]);

  function getRedirectPath(role) {
    if (role === "admin") return "/admin";
    if (role === "gate") return "/gate";
    return "/";
  }

  useEffect(() => {
    if (!auth) return;

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);

      if (currentUser) {
        const role = await getUserRole(currentUser);
        setUserRole(role);
      } else {
        setUserRole("customer");
      }
    });

    return () => unsubscribe();
  }, [getUserRole]);

  async function handleAuth(event) {
    event.preventDefault();
    setMessage("");
    setLoading(true);

    if (!firebaseReady) {
      setMessage("أضف بيانات Firebase في .env.local قبل استخدام تسجيل الدخول.");
      setLoading(false);
      return;
    }

    try {
      setMessage("جاري تسجيل الدخول...");

      if (isLogin) {
        const credential = await signInWithEmailAndPassword(
          auth,
          email.trim(),
          password
        );

        const role = await getUserRole(credential.user);
        setUserRole(role);

        router.push(getRedirectPath(role));
      } else {
        const credential = await createUserWithEmailAndPassword(
          auth,
          email.trim(),
          password
        );

        await setDoc(
          doc(db, "users", credential.user.uid),
          {
            uid: credential.user.uid,
            fullName: fullName.trim(),
            phone: phone.trim(),
            email: credential.user.email,
            role: "customer",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        setUserRole("customer");
        router.push("/");
      }
    } catch (error) {
      console.error("Auth error:", error);

      if (error.code === "auth/invalid-credential") {
        setMessage("البريد الإلكتروني أو كلمة المرور غير صحيحة.");
      } else if (error.code === "auth/user-not-found") {
        setMessage("هذا الحساب غير موجود داخل Firebase Authentication.");
      } else if (error.code === "auth/wrong-password") {
        setMessage("كلمة المرور غير صحيحة.");
      } else if (error.code === "auth/email-already-in-use") {
        setMessage("هذا البريد مستخدم بالفعل. سجل الدخول بدل إنشاء حساب جديد.");
      } else if (error.code === "auth/weak-password") {
        setMessage("كلمة المرور ضعيفة. يجب أن تكون 6 حروف أو أكثر.");
      } else if (error.code === "auth/invalid-email") {
        setMessage("البريد الإلكتروني غير صحيح.");
      } else if (error.code === "auth/operation-not-allowed") {
        setMessage("تسجيل الدخول بالبريد وكلمة المرور غير مفعل في Firebase.");
      } else if (error.code === "permission-denied") {
        setMessage("يوجد مشكلة في صلاحيات Firestore Rules لقراءة roles.");
      } else {
        setMessage(error.message || "حدث خطأ أثناء تسجيل الدخول.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    try {
      await signOut(auth);
      setUser(null);
      setUserRole("customer");
      router.push("/login");
    } catch (error) {
      console.error("Logout error:", error);
      setMessage("حدث خطأ أثناء تسجيل الخروج.");
    }
  }

  return (
    <main className="noxara-page min-h-screen px-4 py-8 text-white sm:px-5 sm:py-10" dir="rtl">
      <div className="mx-auto max-w-md">
        <Link
          href="/"
          className="noxara-gradient-text mb-8 inline-block text-3xl font-black tracking-[0.24em]"
        >
          NOXARA
        </Link>

        <section className="noxara-glass rounded-[1.15rem] p-5 sm:p-6">
          <p className="noxara-section-kicker">TEAM ACCESS</p>
          <h1 className="mt-2 noxara-section-title">
            {user ? "حسابك" : isLogin ? "تسجيل الدخول" : "إنشاء حساب"}
          </h1>

          {user ? (
            <div className="mt-6 space-y-4">
              <p className="rounded-xl border border-white/10 bg-black/20 p-4 text-neutral-200">
                {user.email}
              </p>

              <p className="rounded-xl border border-white/10 bg-black/20 p-4 text-sm text-neutral-300">
                الصلاحية الحالية:{" "}
                <span className="font-black text-[#20d7ff]">{userRole}</span>
              </p>

              {userRole === "admin" && (
                <Link
                  className="noxara-cta block rounded-xl px-5 py-3 text-center font-black text-black"
                  href="/admin"
                >
                  دخول لوحة الأدمن
                </Link>
              )}

              {userRole === "gate" && (
                <Link
                  className="noxara-cta block rounded-xl px-5 py-3 text-center font-black text-black"
                  href="/gate"
                >
                  دخول صفحة البوابة
                </Link>
              )}

              <Link className="noxara-surface block rounded-xl px-5 py-3 text-center font-black text-neutral-100 transition hover:-translate-y-1 hover:border-[#20d7ff]/40" href="/my-tickets">
                عرض تذاكري
              </Link>

              <Link
                className="noxara-surface block rounded-xl px-5 py-3 text-center font-black text-neutral-100 transition hover:-translate-y-1 hover:border-[#20d7ff]/40"
                href="/profile"
              >
                البروفايل
              </Link>

              <button
                type="button"
                className="noxara-surface w-full rounded-xl px-5 py-3 font-bold text-neutral-200 transition hover:-translate-y-1 hover:border-[#20d7ff]/50"
                onClick={handleLogout}
              >
                تسجيل الخروج
              </button>
            </div>
          ) : (
            <form onSubmit={handleAuth} className="mt-6 space-y-4">
              {!isLogin && (
                <>
                  <input
                    required
                    type="text"
                    placeholder="الاسم الكامل"
                    className="input"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                  />

                  <input
                    required
                    type="tel"
                    placeholder="رقم الهاتف / واتساب"
                    className="input"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                  />
                </>
              )}

              <input
                required
                type="email"
                placeholder="البريد الإلكتروني"
                className="input"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />

              <input
                required
                minLength={6}
                type="password"
                placeholder="كلمة المرور"
                className="input"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />

              <button
                type="submit"
                disabled={loading}
                className="noxara-cta w-full rounded-xl px-5 py-3 font-black text-black disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "جاري التحميل..." : isLogin ? "دخول" : "تسجيل حساب"}
              </button>

              <button
                type="button"
                className="w-full text-sm font-bold text-[#20d7ff]"
                onClick={() => {
                  setIsLogin(!isLogin);
                  setMessage("");
                }}
              >
                {isLogin ? "ليس لديك حساب؟ سجل الآن" : "لديك حساب؟ سجل الدخول"}
              </button>
            </form>
          )}

          {message && (
            <p className="mt-4 rounded-lg border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-100">
              {message}
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
