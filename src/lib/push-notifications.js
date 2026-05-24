import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { getMessaging, getToken, isSupported } from "firebase/messaging";
import { app, db, firebaseReady } from "@/src/lib/firebase";

export async function enablePushNotifications(user) {
  if (!firebaseReady || !app || !db || !user) {
    return { ok: false, message: "Firebase is not ready." };
  }

  if (typeof window === "undefined" || !("Notification" in window)) {
    return { ok: false, message: "Notifications are not supported in this browser." };
  }

  const supported = await isSupported().catch(() => false);
  if (!supported) {
    return { ok: false, message: "Firebase messaging is not supported here." };
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return { ok: false, message: "Notification permission was denied." };
  }

  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
  if (!vapidKey) {
    return { ok: false, message: "Missing NEXT_PUBLIC_FIREBASE_VAPID_KEY." };
  }

  const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
  const messaging = getMessaging(app);
  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: registration,
  });

  if (!token) {
    return { ok: false, message: "Could not create a push token." };
  }

  await setDoc(
    doc(db, "users", user.uid),
    {
      pushToken: token,
      pushTokenUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  return { ok: true, token };
}
