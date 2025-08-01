import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import * as admin from "firebase-admin";
import { defineSecret } from "firebase-functions/params";
import fs from "fs";
import path from "path";

const serviceAccountSecret = defineSecret("SERVICE_ACCOUNT_KEY");

let db: FirebaseFirestore.Firestore;

function isEmulator() {
  return process.env.FUNCTIONS_EMULATOR === "true" || process.env.NODE_ENV === "development";
}

export async function initializeAdmin() {
  if (!getApps().length) {
    try {
      const raw = await serviceAccountSecret.value(); 
      console.log(" [initializeAdmin] Raw SERVICE_ACCOUNT_KEY (first 100 chars):", raw?.slice(0, 100));

      if (!raw || raw.trim().length < 50) {
        throw new Error("SERVICE_ACCOUNT_KEY is missing or not a valid JSON string");
      }

      const credentials = JSON.parse(raw);
      initializeApp({
        credential: cert(credentials),
      });

      console.log(" Firebase Admin initialized using secret.");
    } catch (err: any) {
      console.error(" Failed to initialize Firebase Admin:", err.message);

      if (isEmulator()) {
        try {
          const fallbackPath = path.resolve(__dirname, "../../serviceAccountKey.json");
          const credentials = JSON.parse(fs.readFileSync(fallbackPath, "utf8"));
          initializeApp({
            credential: cert(credentials),
          });
          console.warn(" Firebase Admin initialized using local fallback (emulator mode).");
        } catch (fallbackErr: any) {
          console.error(" Emulator fallback failed:", fallbackErr.message);
          throw new Error("Admin SDK init failed");
        }
      } else {
        throw new Error("Admin SDK init failed");
      }
    }

    db = getFirestore();
    db.settings({ ignoreUndefinedProperties: true });
  }

  if (!db) {
    db = getFirestore();
  }

  return db;
}

export const getAdminTimestamp = (ms: number) => Timestamp.fromMillis(ms);

export { admin, db };
