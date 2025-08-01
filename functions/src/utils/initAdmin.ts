import admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

export async function initializeAdmin(): Promise<FirebaseFirestore.Firestore> {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename.replace(/^\/([A-Za-z]:)/, "$1"));

  if (!admin.apps.length) {
    try {
      const isLocal = process.env.FUNCTIONS_EMULATOR === "true" || process.env.NODE_ENV === "development";

      if (isLocal) {
        const localPath = path.resolve(__dirname, "../../../firebase-admin.json");
        const localCreds = JSON.parse(fs.readFileSync(localPath, "utf8"));

        admin.initializeApp({
          credential: admin.credential.cert(localCreds),
        });

        console.log(" Firebase initialized with local serviceAccount (dev/emulator).");
      } else {
        const serviceAccountKey = process.env.SERVICE_ACCOUNT_KEY;

        if (!serviceAccountKey) {
          throw new Error("Missing SERVICE_ACCOUNT_KEY in secrets.");
        }

        const creds = JSON.parse(
          Buffer.from(serviceAccountKey, "base64").toString("utf8")
        );

        if (!creds.type || creds.type !== "service_account") {
          throw new Error("Invalid SERVICE_ACCOUNT_KEY format.");
        }

        admin.initializeApp({
          credential: admin.credential.cert(creds),
        });

        console.log(" Firebase initialized from deployed secret.");
      }
    } catch (err) {
      console.error(" Firebase Admin SDK init failed:", err);
      throw new Error("Firebase Admin SDK could not be initialized.");
    }
  }

  return getFirestore();
}
