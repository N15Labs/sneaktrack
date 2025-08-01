importScripts("https://www.gstatic.com/firebasejs/9.6.10/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/9.6.10/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyCEodZtse1wt8rAS7oeSrHOhV1QiH5nRTw",
  authDomain: "sneaktrack.firebaseapp.com",
  projectId: "sneaktrack-142e0",
  messagingSenderId: "888301726698",
  appId: "1:888301726698:web:48d6c5119f420f25eb2093" 
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage(function (payload) {
  self.registration.showNotification(payload.notification.title, {
    body: payload.notification.body,
    icon: "/favicon.ico",
  });
});
