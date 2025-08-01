"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, getAuth, User } from "firebase/auth";
import { getToken } from "firebase/messaging";
import { doc, setDoc } from "firebase/firestore";
import { app, db, messaging } from "@/lib/firebaseClient";

const auth = getAuth(app);

const AuthContext = createContext<{ user: User | null }>({ user: null });

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setUser(user);

      if (user && messaging) {
        try {
          const fcmToken = await getToken(messaging, {
            vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
          });

          if (fcmToken) {
            await setDoc(
              doc(db, "users", user.uid),
              { fcmToken },
              { merge: true }
            );
          }
        } catch (err) {
          console.error("Error fetching FCM token or updating Firestore:", err);
        }
      }
    });

    return () => unsub();
  }, []);

  return <AuthContext.Provider value={{ user }}>{children}</AuthContext.Provider>;
};

export const useUser = () => useContext(AuthContext);
