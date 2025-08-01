"use client";

import { useEffect } from "react";
import { AuthProvider } from "@/lib/authContext";

export default function LayoutClient({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/firebase-messaging-sw.js")
        .then((registration) => {
          console.log(" Firebase messaging service worker registered", registration);
        })
        .catch((err) => {
          console.error(" SW registration failed: ", err);
        });
    }
  }, []);

  return <AuthProvider>{children}</AuthProvider>;
}
