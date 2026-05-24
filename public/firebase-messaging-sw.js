importScripts("https://www.gstatic.com/firebasejs/12.6.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/12.6.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyCYNsqOe05HbV6F8kDDEZtW-8qbECg1-yM",
  authDomain: "noxara-2bdfb.firebaseapp.com",
  projectId: "noxara-2bdfb",
  storageBucket: "noxara-2bdfb.firebasestorage.app",
  messagingSenderId: "11758780735",
  appId: "1:11758780735:web:b9256c2f3aad2b2b8bd38a",
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload?.notification?.title || "NOXARA";
  const options = {
    body: payload?.notification?.body || "You have a new notification.",
    icon: "/noxara-logo.jpg",
    badge: "/noxara-logo.jpg",
    data: payload?.data || {},
  };

  self.registration.showNotification(title, options);
});
