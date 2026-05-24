"use client";

import Link from "next/link";
import * as XLSX from "xlsx";
import { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import {
  auth,
  db,
  firebaseReady,
  listFromEnv,
  serverTimestamp,
} from "@/src/lib/firebase";
import {
  defaultTicketTypes,
  eventDetails,
  formatPrice,
  makeTicketToken,
  makeWhatsappLink,
  ticketCategories,
} from "@/src/lib/tickets";

export default function AdminPage() {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState("guest");
  const [roleLoading, setRoleLoading] = useState(Boolean(auth && firebaseReady));

  const [orders, setOrders] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [serials, setSerials] = useState([]);
  const [ticketTypes, setTicketTypes] = useState([]);

  const [message, setMessage] = useState("");
  const [roleCheckReason, setRoleCheckReason] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [serialUpload, setSerialUpload] = useState("");
  const [serialFileName, setSerialFileName] = useState("");
  const [serialSearch, setSerialSearch] = useState("");
  const [serialStatusFilter, setSerialStatusFilter] = useState("all");

  const [ticketTypeDraft, setTicketTypeDraft] = useState(
    makeBlankTicketType(defaultTicketTypes[0])
  );

  const adminEmails = useMemo(
    () =>
      listFromEnv(process.env.NEXT_PUBLIC_ADMIN_EMAILS).map((email) =>
        email.toLowerCase()
      ),
    []
  );
  const adminUids = useMemo(
    () => listFromEnv(process.env.NEXT_PUBLIC_ADMIN_UIDS),
    []
  );

  const isAdmin = role === "admin";

  const getUserRole = useCallback((currentUser) => {
    const email = currentUser?.email?.toLowerCase() || "";
    const uid = currentUser?.uid || "";
    if (adminUids.includes(uid)) return "admin";
    if (adminEmails.includes(email)) return "admin";
    return null;
  }, [adminEmails, adminUids]);

  async function pushNotification(payload) {
    const notificationRef = doc(collection(db, "notifications"));
    await setDoc(notificationRef, {
      id: notificationRef.id,
      userId: payload.userId,
      title: payload.title,
      body: payload.body,
      type: payload.type,
      orderId: payload.orderId || "",
      ticketId: payload.ticketId || "",
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  useEffect(() => {
    if (!auth || !firebaseReady) {
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setMessage("");
      setRoleCheckReason("");

      if (!currentUser) {
        setRole("guest");
        setRoleCheckReason("سجّل دخولك بحساب الأدمن أولًا.");
        setRoleLoading(false);
        return;
      }

      setRoleLoading(true);

      const emailRole = getUserRole(currentUser);

      try {
        if (emailRole) {
          setRole(emailRole);
          setRoleCheckReason("تم التعرف على الحساب من الإيميل/UID.");
          setRoleLoading(false);
          return;
        }

        if (!db) {
          setRole("customer");
          setRoleCheckReason("Firebase Firestore غير متاح حاليًا.");
          setRoleLoading(false);
          return;
        }

        const roleRef = doc(db, "roles", currentUser.uid);
        const roleSnap = await getDoc(roleRef);

        if (roleSnap.exists()) {
          const firestoreRole = String(roleSnap.data()?.role || "")
            .trim()
            .toLowerCase();

          if (firestoreRole === "admin") {
            setRole("admin");
            setRoleCheckReason("تم العثور على roles/{uid} وتأكيد أنه admin.");
            setRoleLoading(false);
            return;
          }

          if (firestoreRole === "gate") {
            setRole("gate");
            setRoleCheckReason("تم العثور على roles/{uid} وتأكيد أنه gate.");
            setRoleLoading(false);
            return;
          }

          if (firestoreRole === "customer") {
            setRole("customer");
            setRoleCheckReason("وثيقة roles/{uid} موجودة لكنها customer.");
            setRoleLoading(false);
            return;
          }
        }

        setRole("customer");
        setRoleCheckReason("لم يتم العثور على roles/{uid} لهذا الحساب.");
      } catch (error) {
        console.error("Error reading admin role:", error);

        if (emailRole) {
          setRole(emailRole);
          setRoleCheckReason("تم الاعتماد على الإيميل أو UID كأولوية.");
        } else {
          setRole("customer");

          if (error?.code === "permission-denied") {
            setRoleCheckReason("Firestore Rules تمنع قراءة roles/{uid}.");
            setMessage(
              "Firestore Rules تمنع قراءة roles. اسمح للمستخدم بقراءة roles/{uid} الخاص به."
            );
          } else {
            setRoleCheckReason("تعذر قراءة roles/{uid} من Firestore.");
            setMessage("تعذر التحقق من صلاحية الحساب.");
          }
        }
      } finally {
        setRoleLoading(false);
      }
    });

    return () => unsubscribe();
  }, [getUserRole]);

  useEffect(() => {
    if (!db || role !== "admin") return;

    const ordersQuery = query(
      collection(db, "orders"),
      orderBy("createdAt", "desc")
    );

    const unsubscribeOrders = onSnapshot(
      ordersQuery,
      (snapshot) => {
        setOrders(
          snapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            ...docSnap.data(),
          }))
        );
      },
      (error) => {
        console.error("Orders snapshot error:", error);
        setMessage("حدث خطأ أثناء تحميل الطلبات.");
      }
    );

    const unsubscribeTickets = onSnapshot(
      collection(db, "tickets"),
      (snapshot) => {
        setTickets(
          snapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            ...docSnap.data(),
          }))
        );
      },
      (error) => {
        console.error("Tickets snapshot error:", error);
        setMessage("حدث خطأ أثناء تحميل التذاكر.");
      }
    );

    const unsubscribeSerials = onSnapshot(
      collection(db, "serials"),
      (snapshot) => {
        setSerials(
          snapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            ...docSnap.data(),
          }))
        );
      },
      (error) => {
        console.error("Serials snapshot error:", error);
        setMessage("حدث خطأ أثناء تحميل السريالات.");
      }
    );

    const unsubscribeTicketTypes = onSnapshot(
      collection(db, "ticketTypes"),
      (snapshot) => {
        setTicketTypes(
          snapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            ...docSnap.data(),
          }))
        );
      },
      (error) => {
        console.error("Ticket types snapshot error:", error);
        setMessage("حدث خطأ أثناء تحميل أنواع التذاكر.");
      }
    );

    return () => {
      unsubscribeOrders();
      unsubscribeTickets();
      unsubscribeSerials();
      unsubscribeTicketTypes();
    };
  }, [role]);

  const stats = useMemo(() => {
    const pending = orders.filter((order) => order.status === "pending").length;
    const approved = orders.filter(
      (order) => order.status === "approved"
    ).length;

    const revenue = orders
      .filter((order) => order.status === "approved" || order.status === "used")
      .reduce((sum, order) => sum + Number(order.total || 0), 0);

    const usedTickets = tickets.filter(
      (ticket) => ticket.status === "used"
    ).length;

    const availableSerials = serials.filter(
      (serial) => serial.status === "available"
    ).length;

    const usedSerials = serials.filter(
      (serial) => serial.status === "used"
    ).length;

    const blockedSerials = serials.filter(
      (serial) => serial.status === "blocked"
    ).length;

    return {
      pending,
      approved,
      revenue,
      usedTickets,
      totalTickets: tickets.length,
      availableSerials,
      usedSerials,
      blockedSerials,
    };
  }, [orders, tickets, serials]);

  const filteredOrders = useMemo(() => {
    const needle = search.trim().toLowerCase();

    return orders.filter((order) => {
      const matchesStatus =
        statusFilter === "all" || order.status === statusFilter;

      const matchesCategory =
        categoryFilter === "all" || order.categoryId === categoryFilter;

      const text = [
        order.id,
        order.customerName,
        order.phone,
        order.userEmail,
        order.categoryTitle,
      ]
        .join(" ")
        .toLowerCase();

      return matchesStatus && matchesCategory && (!needle || text.includes(needle));
    });
  }, [orders, search, statusFilter, categoryFilter]);

  const filteredSerials = useMemo(() => {
    const needle = normalizeSerial(serialSearch);

    return serials
      .filter(
        (serial) =>
          serialStatusFilter === "all" || serial.status === serialStatusFilter
      )
      .filter((serial) => !needle || normalizeSerial(serial.serial).includes(needle))
      .sort((a, b) => String(a.serial).localeCompare(String(b.serial)));
  }, [serials, serialSearch, serialStatusFilter]);

  async function approve(order) {
    setMessage("");

    try {
      const batch = writeBatch(db);

      const attendeeNames = order.attendees?.length
        ? order.attendees
        : Array.from(
            { length: Number(order.quantity || 1) },
            (_, index) => `${order.customerName} ${index + 1}`
          );

      attendeeNames.forEach((attendeeName, index) => {
        const ticketRef = doc(collection(db, "tickets"));

        batch.set(ticketRef, {
          id: ticketRef.id,
          orderId: order.id,
          userId: order.userId,
          userEmail: order.userEmail,
          customerName: order.customerName,
          attendeeName,
          phone: order.phone,
          categoryId: order.categoryId,
          categoryTitle: order.categoryTitle,
          token: makeTicketToken(),
          serial: "",
          serialId: "",
          ticketNumber: index + 1,
          status: "approved",
          createdAt: serverTimestamp(),
          approvedAt: serverTimestamp(),
          approvedBy: user.email,
          usedAt: null,
          usedBy: null,
        });
      });

      batch.update(doc(db, "orders", order.id), {
        status: "approved",
        approvedAt: serverTimestamp(),
        approvedBy: user.email,
        updatedAt: serverTimestamp(),
        timeline: [
          { label: "تم إرسال الطلب", status: "done" },
          { label: "تمت مراجعة التحويل", status: "done" },
          { label: "تم إصدار QR", status: "done" },
        ],
      });

      await batch.commit();

      await pushNotification({
        userId: order.userId,
        title: "تمت الموافقة على طلبك",
        body: `تمت الموافقة على طلب ${order.id} وإصدار ${attendeeNames.length} QR.`,
        type: "order-approved",
        orderId: order.id,
      });

      setMessage(
        `تمت الموافقة على طلب ${order.id} وإصدار ${attendeeNames.length} QR.`
      );
    } catch (error) {
      console.error("Approve order error:", error);
      setMessage("حدث خطأ أثناء الموافقة على الطلب.");
    }
  }

  async function uploadSerials(event) {
    event.preventDefault();
    setMessage("");

    try {
      const uniqueSerials = extractSerialsFromText(serialUpload);

      if (!uniqueSerials.length) {
        setMessage("اكتب السريالات أولا.");
        return;
      }

      const existing = new Set(serials.map((serial) => serial.id));
      const newSerials = uniqueSerials.filter((serial) => !existing.has(serial));

      if (!newSerials.length) {
        setMessage("كل السريالات التي كتبتها موجودة بالفعل.");
        return;
      }

      const chunkSize = 450;
      for (let index = 0; index < newSerials.length; index += chunkSize) {
        const chunk = newSerials.slice(index, index + chunkSize);
        const batch = writeBatch(db);

        chunk.forEach((serial) => {
          const serialRef = doc(db, "serials", serial);

          batch.set(serialRef, {
            id: serial,
            serial,
            categoryId: "",
            categoryTitle: "تذكرة ورقية",
            status: "available",
            createdAt: serverTimestamp(),
            createdBy: user.email,
            updatedAt: serverTimestamp(),
          });
        });

        await batch.commit();
        setMessage(`جاري رفع السريالات... ${Math.min(index + chunk.length, newSerials.length)} / ${newSerials.length}`);
      }

      setSerialUpload("");
      setMessage(
        `تم رفع ${newSerials.length} سريال ورقي. تم تجاهل ${
          uniqueSerials.length - newSerials.length
        } سريال مكرر.`
      );
    } catch (error) {
      console.error("Upload serials error:", error);
      setMessage(getFirestoreErrorMessage(error, "رفع السريالات"));
    }
  }

  async function importSerialSheet(file) {
    if (!file) return;

    setMessage("");
    setSerialFileName(file.name);

    try {
      const extension = file.name.split(".").pop()?.toLowerCase();

      if (extension === "csv") {
        const text = await file.text();
        setSerialUpload(
          extractSerialsFromRows(
            text.split(/\r?\n/).map((line) => line.split(","))
          ).join("\n")
        );
        return;
      }

      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(firstSheet, {
        header: 1,
        raw: false,
        defval: "",
      });

      setSerialUpload(extractSerialsFromRows(rows).join("\n"));
    } catch (error) {
      console.error("Import serial sheet error:", error);
      setMessage(getFirestoreErrorMessage(error, "قراءة ملف السريالات"));
    }
  }

  async function updateSerialStatus(serial, status) {
    setMessage("");

    try {
      await updateDoc(doc(db, "serials", serial.id), {
        status,
        updatedAt: serverTimestamp(),
        updatedBy: user.email,
      });

      setMessage(
        `تم تحديث السريال ${serial.serial} إلى ${serialStatusLabel(status)}.`
      );
    } catch (error) {
      console.error("Update serial status error:", error);
      setMessage(getFirestoreErrorMessage(error, "تحديث حالة السريال"));
    }
  }

  async function saveTicketType(event) {
    event.preventDefault();
    setMessage("");

    try {
      const id = slugify(
        ticketTypeDraft.id || ticketTypeDraft.arabicTitle || ticketTypeDraft.title
      );

      if (!id) {
        setMessage("اكتب اسم نوع التذكرة أولا.");
        return;
      }

      const payload = {
        id,
        title: ticketTypeDraft.title || id,
        arabicTitle: ticketTypeDraft.arabicTitle || ticketTypeDraft.title || id,
        price: Number(ticketTypeDraft.price || 0),
        capacity: Number(ticketTypeDraft.capacity || 0),
        order: Number(ticketTypeDraft.order || 0),
        active: ticketTypeDraft.active !== false,
        features: (ticketTypeDraft.features || "")
          .split(/\n|,/)
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 6),
        updatedAt: serverTimestamp(),
        updatedBy: user.email,
      };

      await setDoc(doc(db, "ticketTypes", id), payload, { merge: true });

      setMessage(`تم حفظ نوع التذكرة ${payload.arabicTitle}.`);
      setTicketTypeDraft(makeBlankTicketType(payload));
    } catch (error) {
      console.error("Save ticket type error:", error);
      setMessage("حدث خطأ أثناء حفظ نوع التذكرة.");
    }
  }

  async function deleteTicketType(typeId) {
    setMessage("");

    try {
      await deleteDoc(doc(db, "ticketTypes", typeId));
      setMessage(`تم حذف نوع التذكرة ${typeId}.`);
    } catch (error) {
      console.error("Delete ticket type error:", error);
      setMessage("حدث خطأ أثناء حذف نوع التذكرة.");
    }
  }

  async function reject(order) {
    setMessage("");

    try {
      await updateDoc(doc(db, "orders", order.id), {
        status: "rejected",
        rejectedAt: serverTimestamp(),
        rejectedBy: user.email,
        updatedAt: serverTimestamp(),
        timeline: [
          { label: "تم إرسال الطلب", status: "done" },
          { label: "مراجعة التحويل", status: "done" },
          { label: "تم رفض الطلب", status: "rejected" },
        ],
      });

      await pushNotification({
        userId: order.userId,
        title: "تم رفض الطلب",
        body: `تم رفض الطلب ${order.id}. راجع تفاصيل التحويل أو تواصل مع الإدارة.`,
        type: "order-rejected",
        orderId: order.id,
      });

      setMessage(`تم رفض طلب ${order.id}.`);
    } catch (error) {
      console.error("Reject order error:", error);
      setMessage("حدث خطأ أثناء رفض الطلب.");
    }
  }

  function exportCsv() {
    const rows = filteredOrders.map((order) => ({
      orderId: order.id,
      customerName: order.customerName,
      phone: order.phone,
      email: order.userEmail,
      category: order.categoryTitle,
      quantity: order.quantity,
      attendees: (order.attendees || []).join(" | "),
      subtotal: order.subtotal || order.unitPrice * order.quantity,
      discount: order.discount || 0,
      total: order.total,
      status: order.status,
      coupon: order.couponCode || "",
    }));

    downloadCsv(rows.length ? rows : [{ orderId: "" }], `noxara-orders-${new Date().toISOString().slice(0, 10)}.csv`);
  }

  function exportSerialsCsv() {
    const rows = filteredSerials.map((serial) => ({
      serial: serial.serial,
      status: serial.status,
      usedAt: serial.usedAt?.toDate?.().toISOString?.() || "",
      usedBy: serial.usedBy || "",
      createdBy: serial.createdBy || "",
    }));

    downloadCsv(
      rows.length ? rows : [{ serial: "" }],
      `noxara-serials-${new Date().toISOString().slice(0, 10)}.csv`
    );
  }

  function downloadSerialTemplate() {
    downloadCsv(
      [{ serial: "NOX-0001" }, { serial: "NOX-0002" }, { serial: "NOX-0003" }],
      "noxara-serial-template.csv"
    );
  }

  return (
    <main className="noxara-page min-h-screen px-4 py-8 text-white sm:px-5 sm:py-10" dir="rtl">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href="/"
            className="noxara-gradient-text text-2xl font-black tracking-[0.18em] sm:text-3xl sm:tracking-[0.24em]"
          >
            NOXARA
          </Link>

          <Link
            className="noxara-cta rounded-xl px-4 py-2 font-black text-black"
            href="/login"
          >
            دخول الأدمن
          </Link>
        </header>

        <section className="mt-10">
          <p className="noxara-section-kicker">MANAGEMENT PANEL</p>
          <h1 className="mt-2 noxara-section-title">لوحة إدارة الحجز</h1>
          <p className="mt-3 max-w-2xl text-neutral-400">
            راجع التحويلات، وافق على الطلبات، تابع الإيرادات، وابحث بسرعة برقم
            الطلب أو رقم الموبايل.
          </p>
        </section>

        {!firebaseReady && (
          <Alert text="أضف بيانات Firebase في .env.local لتشغيل النظام." />
        )}

        {firebaseReady && roleLoading && (
          <Alert text={roleCheckReason || "جاري التحقق من صلاحية الحساب..."} />
        )}

        {firebaseReady && !roleLoading && !user && (
          <Alert text="سجل دخولك بحساب الأدمن." />
        )}

        {user && !roleLoading && !isAdmin && (
          <Alert
            text={`هذا الحساب ليس أدمن. الصلاحية الحالية: ${role}. UID: ${user.uid}`}
          />
        )}

        {message && (
          <p className="mt-6 rounded-xl border border-[#20d7ff]/30 bg-[#20d7ff]/10 p-4 text-cyan-50">
            {message}
          </p>
        )}

        {!roleLoading && isAdmin && (
          <>
          <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <Stat label="طلبات قيد المراجعة" value={stats.pending} />
            <Stat label="طلبات موافق عليها" value={stats.approved} />
            <Stat label="إجمالي المبيعات" value={formatPrice(stats.revenue)} />
              <Stat label="QR مستخدم" value={stats.usedTickets} />
              <Stat label="QR صادر" value={stats.totalTickets} />
              <Stat label="سريالات متاحة" value={stats.availableSerials} />
              <Stat label="سريالات مستخدمة" value={stats.usedSerials} />
              <Stat label="سريالات موقوفة" value={stats.blockedSerials} />
            </section>

            <form
              onSubmit={uploadSerials}
              className="noxara-glass mt-6 grid gap-4 rounded-[1.15rem] p-4 lg:grid-cols-[1fr_auto]"
            >
              <div className="space-y-3">
                <div>
                  <p className="text-sm font-black text-[#20d7ff]">
                    رفع سريالات التذاكر الورقية
                  </p>
                  <p className="mt-1 text-xs text-neutral-400">
                    السريالات عشوائية وغير مرتبطة بفئة. البوابة تتحقق من وجود
                    السريال فقط وأنه لم يستخدم من قبل.
                  </p>
                </div>

                <input
                  accept=".xlsx,.xls,.csv"
                  className="input file:ml-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-1 file:text-sm file:font-black file:text-black"
                  type="file"
                  onChange={(event) => importSerialSheet(event.target.files?.[0])}
                />

                <textarea
                  className="input min-h-28"
                  placeholder="الصق السريالات هنا، أو ارفع Excel/CSV. استخدم عمود serial أو أول عمود في الشيت."
                  value={serialUpload}
                  onChange={(event) => setSerialUpload(event.target.value)}
                />

                <p className="text-xs font-bold text-neutral-400">
                  {serialFileName ? `ملف: ${serialFileName} - ` : ""}
                  السريالات الجاهزة للرفع:{" "}
                  {extractSerialsFromText(serialUpload).length}
                </p>
              </div>

              <button className="btn-primary" type="submit">
                رفع السريالات
              </button>
            </form>

            <section className="noxara-glass mt-6 rounded-[1.15rem] p-4">
              <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
                <div>
                  <p className="text-sm font-black text-[#20d7ff]">
                    إدارة السريالات الورقية
                  </p>
                  <p className="mt-1 text-xs text-neutral-400">
                    ابحث، فلتر، صدر CSV، أو أوقف سريال مشكوك فيه.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    className="btn-secondary"
                    onClick={downloadSerialTemplate}
                    type="button"
                  >
                    تحميل قالب CSV
                  </button>

                  <button
                    className="btn-primary"
                    onClick={exportSerialsCsv}
                    type="button"
                  >
                    تصدير السريالات
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-[1fr_220px]">
                <input
                  className="input"
                  placeholder="بحث برقم السريال..."
                  value={serialSearch}
                  onChange={(event) => setSerialSearch(event.target.value)}
                />

                <select
                  className="input"
                  value={serialStatusFilter}
                  onChange={(event) => setSerialStatusFilter(event.target.value)}
                >
                  <option value="all">كل السريالات</option>
                  <option value="available">متاح</option>
                  <option value="used">مستخدم</option>
                  <option value="blocked">موقوف</option>
                </select>
              </div>

              <div className="mt-4 max-h-[420px] overflow-auto rounded-2xl border border-white/10">
                <div className="grid min-w-[720px] grid-cols-[1fr_160px_1fr_220px] gap-3 bg-white/10 p-3 text-sm font-black text-neutral-300">
                  <span>السريال</span>
                  <span>الحالة</span>
                  <span>آخر استخدام</span>
                  <span>إجراء</span>
                </div>

                {filteredSerials.slice(0, 250).map((serial) => (
                  <div
                    key={serial.id}
                    className="grid min-w-[720px] grid-cols-[1fr_160px_1fr_220px] gap-3 border-t border-white/10 p-3 text-sm"
                  >
                    <span className="font-black">{serial.serial}</span>

                    <span className="rounded-full bg-white/10 px-3 py-1 text-center font-bold">
                      {serialStatusLabel(serial.status)}
                    </span>

                    <span className="text-neutral-400">
                      {formatDate(serial.usedAt)}{" "}
                      {serial.usedBy ? `- ${serial.usedBy}` : ""}
                    </span>

                    <div className="flex flex-wrap gap-2">
                      {serial.status !== "blocked" && serial.status !== "used" && (
                        <button
                          className="btn-danger"
                          type="button"
                          onClick={() => updateSerialStatus(serial, "blocked")}
                        >
                          إيقاف
                        </button>
                      )}

                      {serial.status === "blocked" && (
                        <button
                          className="btn-primary"
                          type="button"
                          onClick={() => updateSerialStatus(serial, "available")}
                        >
                          إعادة تفعيل
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {filteredSerials.length > 250 && (
                <p className="mt-3 text-xs text-neutral-400">
                  يتم عرض أول 250 سريال فقط. استخدم البحث لتضييق النتائج.
                </p>
              )}
            </section>

            <section className="noxara-glass mt-6 rounded-[1.15rem] p-4">
              <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
                <div>
                  <p className="text-sm font-black text-[#20d7ff]">
                    أنواع التذاكر
                  </p>
                  <p className="mt-1 text-xs text-neutral-400">
                    اضف نوع جديد أو عدل السعر والعدد المتاح من هنا. الواجهة
                    الرئيسية هتقرأ القيم من Firestore تلقائيا.
                  </p>
                </div>

                <button
                  className="btn-secondary"
                  type="button"
                  onClick={() =>
                    setTicketTypeDraft(makeBlankTicketType(defaultTicketTypes[0]))
                  }
                >
                  نوع جديد
                </button>
              </div>

              <form onSubmit={saveTicketType} className="mt-4 grid gap-3 lg:grid-cols-2">
                <input
                  className="input"
                  placeholder="ID اختياري مثل regular2"
                  value={ticketTypeDraft.id}
                  onChange={(event) =>
                    setTicketTypeDraft({
                      ...ticketTypeDraft,
                      id: event.target.value,
                    })
                  }
                />

                <input
                  className="input"
                  placeholder="الاسم الإنجليزي"
                  value={ticketTypeDraft.title}
                  onChange={(event) =>
                    setTicketTypeDraft({
                      ...ticketTypeDraft,
                      title: event.target.value,
                    })
                  }
                />

                <input
                  className="input"
                  placeholder="الاسم العربي"
                  value={ticketTypeDraft.arabicTitle}
                  onChange={(event) =>
                    setTicketTypeDraft({
                      ...ticketTypeDraft,
                      arabicTitle: event.target.value,
                    })
                  }
                />

                <div className="grid gap-3 sm:grid-cols-3">
                  <input
                    className="input"
                    type="number"
                    placeholder="السعر"
                    value={ticketTypeDraft.price}
                    onChange={(event) =>
                      setTicketTypeDraft({
                        ...ticketTypeDraft,
                        price: event.target.value,
                      })
                    }
                  />

                  <input
                    className="input"
                    type="number"
                    placeholder="العدد المتاح"
                    value={ticketTypeDraft.capacity}
                    onChange={(event) =>
                      setTicketTypeDraft({
                        ...ticketTypeDraft,
                        capacity: event.target.value,
                      })
                    }
                  />

                  <input
                    className="input"
                    type="number"
                    placeholder="الترتيب"
                    value={ticketTypeDraft.order}
                    onChange={(event) =>
                      setTicketTypeDraft({
                        ...ticketTypeDraft,
                        order: event.target.value,
                      })
                    }
                  />
                </div>

                <textarea
                  className="input min-h-28 lg:col-span-2"
                  placeholder="المميزات، كل ميزة في سطر أو مفصولة بفاصلة"
                  value={ticketTypeDraft.features}
                  onChange={(event) =>
                    setTicketTypeDraft({
                      ...ticketTypeDraft,
                      features: event.target.value,
                    })
                  }
                />

                <label className="flex items-center gap-2 text-sm text-neutral-300">
                  <input
                    type="checkbox"
                    checked={ticketTypeDraft.active !== false}
                    onChange={(event) =>
                      setTicketTypeDraft({
                        ...ticketTypeDraft,
                        active: event.target.checked,
                      })
                    }
                  />
                  نشط
                </label>

                <button className="btn-primary justify-self-start" type="submit">
                  حفظ نوع التذكرة
                </button>
              </form>

              <div className="mt-6 overflow-hidden rounded-2xl border border-white/10">
                <div className="grid grid-cols-[1fr_0.7fr_0.7fr_0.7fr_1fr] gap-3 bg-white/10 p-3 text-sm font-black text-neutral-300">
                  <span>النوع</span>
                  <span>السعر</span>
                  <span>المتاح</span>
                  <span>الحالة</span>
                  <span>إجراء</span>
                </div>

                {(ticketTypes.length ? ticketTypes : defaultTicketTypes).map(
                  (type) => (
                    <div
                      key={type.id}
                      className="grid grid-cols-[1fr_0.7fr_0.7fr_0.7fr_1fr] gap-3 border-t border-white/10 p-3 text-sm"
                    >
                      <span className="font-black">
                        {type.arabicTitle || type.title}
                      </span>

                      <span>{formatPrice(type.price)}</span>
                      <span>{type.capacity}</span>
                      <span>{type.active === false ? "غير نشط" : "نشط"}</span>

                      <div className="flex flex-wrap gap-2">
                        <button
                          className="btn-secondary"
                          type="button"
                          onClick={() =>
                            setTicketTypeDraft(makeBlankTicketType(type))
                          }
                        >
                          تعديل
                        </button>

                        <button
                          className="btn-danger"
                          type="button"
                          onClick={() => deleteTicketType(type.id)}
                        >
                          حذف
                        </button>
                      </div>
                    </div>
                  )
                )}
              </div>
            </section>

            <section className="noxara-glass mt-6 grid gap-3 rounded-2xl p-4 md:grid-cols-[1fr_190px_190px_auto]">
              <input
                className="input"
                placeholder="بحث برقم الطلب، الاسم، الموبايل، الإيميل..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />

              <select
                className="input"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                <option value="all">كل الحالات</option>
                <option value="pending">قيد المراجعة</option>
                <option value="approved">موافق عليه</option>
                <option value="rejected">مرفوض</option>
              </select>

              <select
                className="input"
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
              >
                <option value="all">كل الفئات</option>
                {ticketCategories.map((ticket) => (
                  <option key={ticket.id} value={ticket.id}>
                    {ticket.arabicTitle}
                  </option>
                ))}
              </select>

              <button className="btn-primary" onClick={exportCsv} type="button">
                تصدير CSV
              </button>
            </section>

            <div className="noxara-glass mt-8 overflow-hidden rounded-[1.15rem]">
              <div className="grid grid-cols-[1.2fr_0.9fr_0.8fr_0.9fr] gap-4 bg-white/10 p-4 text-sm font-black text-neutral-300">
                <span>العميل</span>
                <span>التذكرة</span>
                <span>الحالة</span>
                <span>إجراء</span>
              </div>

              {filteredOrders.map((order) => (
                <article
                  key={order.id}
                  className="grid grid-cols-1 gap-4 border-t border-white/10 bg-white/[0.035] p-4 transition hover:bg-white/[0.07] md:grid-cols-[1.2fr_0.9fr_0.8fr_0.9fr]"
                >
                  <div>
                    <p className="font-black">{order.customerName}</p>
                    <p className="text-sm text-neutral-400">{order.phone}</p>
                    <p className="text-xs text-neutral-500">{order.userEmail}</p>
                    <p className="mt-2 text-xs text-neutral-500">#{order.id}</p>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {(order.attendees || []).map((name) => (
                        <span
                          key={name}
                          className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-neutral-200"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="font-bold">{order.categoryTitle}</p>
                    <p className="text-sm text-neutral-400">
                      {order.quantity} × {formatPrice(order.unitPrice)}
                    </p>

                    {order.discount > 0 && (
                      <p className="text-sm text-[#20d7ff]">
                        خصم: {formatPrice(order.discount)}
                      </p>
                    )}

                    <p className="font-black">{formatPrice(order.total)}</p>
                  </div>

                  <Status status={order.status} />

                  <div className="flex flex-wrap gap-2">
                    <a
                      className="btn-secondary"
                      href={makeWhatsappLink(
                        order.id,
                        order.categoryTitle,
                        order.total
                      )}
                      target="_blank"
                      rel="noreferrer"
                    >
                      فتح واتساب الدفع
                    </a>

                    <span className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-bold text-neutral-300">
                      راجع السكرين على {eventDetails.whatsappDisplay}
                    </span>

                    {order.status === "pending" && (
                      <>
                        <button
                          className="btn-primary"
                          type="button"
                          onClick={() => approve(order)}
                        >
                          موافقة وإصدار QR
                        </button>

                        <button
                          className="btn-danger"
                          type="button"
                          onClick={() => reject(order)}
                        >
                          رفض
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

function normalizeSerial(value) {
  return String(value || "").trim().toUpperCase().replace(/\s+/g, "");
}

function slugify(value) {
  return (
    String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[\u0600-\u06FF]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || ""
  );
}

function makeBlankTicketType(type = {}) {
  return {
    id: type.id || "",
    title: type.title || "",
    arabicTitle: type.arabicTitle || "",
    price: type.price || 0,
    capacity: type.capacity || 0,
    order: type.order || 0,
    active: type.active !== false,
    features: Array.isArray(type.features) ? type.features.join("\n") : "",
  };
}

function downloadCsv(rows, filename) {
  const headers = Object.keys(rows[0] || { serial: "" });

  const csv = [
    headers.join(","),
    ...rows.map((row) =>
      headers
        .map((header) => `"${String(row[header] ?? "").replaceAll('"', '""')}"`)
        .join(",")
    ),
  ].join("\n");

  const blob = new Blob([`\uFEFF${csv}`], {
    type: "text/csv;charset=utf-8",
  });

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  anchor.click();

  URL.revokeObjectURL(url);
}

function serialStatusLabel(status) {
  const labels = {
    available: "متاح",
    used: "مستخدم",
    blocked: "موقوف",
  };

  return labels[status] || status || "غير محدد";
}

function formatDate(value) {
  if (!value) return "-";

  const date = value.toDate ? value.toDate() : new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("ar-EG");
}

function extractSerialsFromText(text) {
  return [
    ...new Set(
      String(text || "")
        .split(/[\n,;\t ]+/)
        .map(normalizeSerial)
        .filter(Boolean)
    ),
  ];
}

function extractSerialsFromRows(rows) {
  if (!rows?.length) return [];

  const header = rows[0].map((cell) =>
    String(cell || "").trim().toLowerCase()
  );

  const serialColumn = header.findIndex((cell) =>
    ["serial", "serial number", "serial_number", "السريال", "سريال"].includes(
      cell
    )
  );

  const startIndex = serialColumn >= 0 ? 1 : 0;
  const columnIndex = serialColumn >= 0 ? serialColumn : 0;

  return [
    ...new Set(
      rows
        .slice(startIndex)
        .map((row) => normalizeSerial(row[columnIndex]))
        .filter(Boolean)
    ),
  ];
}

function getFirestoreErrorMessage(error, action) {
  if (error?.code === "resource-exhausted") {
    return `وصلت لحد Firestore اليومي أثناء ${action}. انتظر إعادة الضبط اليومي أو فعّل خطة مدفوعة.`;
  }

  if (error?.code === "permission-denied") {
    return `Firestore Rules تمنع ${action}. راجع صلاحيات roles والأدمن.`;
  }

  if (error?.code === "unavailable") {
    return `Firestore غير متاح الآن أثناء ${action}. حاول مرة أخرى بعد قليل.`;
  }

  return `حدث خطأ أثناء ${action}.`;
}

function Alert({ text }) {
  return (
    <p className="mt-8 rounded-xl border border-[#20d7ff]/30 bg-[#20d7ff]/10 p-4 text-cyan-50">
      {text}
    </p>
  );
}

function Stat({ label, value }) {
  return (
    <div className="noxara-card rounded-2xl border border-white/10 bg-white/[0.045] p-4">
      <p className="text-xs font-black text-[#20d7ff]">{label}</p>
      <p className="mt-2 text-2xl font-black">{value}</p>
    </div>
  );
}

function Status({ status }) {
  const tone =
    status === "approved"
      ? "bg-[#20d7ff]/15 text-cyan-100"
      : status === "rejected"
      ? "bg-red-400/15 text-red-100"
      : "bg-[#f24aa7]/15 text-pink-100";

  const labels = {
    pending: "قيد المراجعة",
    approved: "موافق عليه",
    rejected: "مرفوض",
    used: "مستخدم",
  };

  return (
    <span
      className={`h-fit rounded-full px-4 py-2 text-center text-sm font-black ${tone}`}
    >
      {labels[status] || status}
    </span>
  );
}
