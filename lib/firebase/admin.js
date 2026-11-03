import { cert, getApps, getApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { firebaseConfig } from "@/lib/firebase/config";

function normalizeServiceAccount(input) {
  if (!input) return null;
  let value = input;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    try {
      value = JSON.parse(trimmed);
    } catch {
      try {
        value = JSON.parse(Buffer.from(trimmed, "base64").toString("utf8"));
      } catch {
        return null;
      }
    }
  }
  if (typeof value !== "object" || Array.isArray(value)) return null;

  const privateKey = String(value.private_key || value.privateKey || "").replace(/\\n/g, "\n");
  const clientEmail = String(value.client_email || value.clientEmail || "").trim();
  const projectId = String(value.project_id || value.projectId || firebaseConfig.projectId || "").trim();
  if (!privateKey.includes("BEGIN PRIVATE KEY") || !clientEmail.includes("@")) return null;

  return {
    ...value,
    type: value.type || "service_account",
    project_id: projectId,
    client_email: clientEmail,
    private_key: privateKey,
  };
}

function readServiceAccountFromEnv() {
  const fromJson = normalizeServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  if (fromJson) return fromJson;

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const projectId = process.env.FIREBASE_PROJECT_ID || firebaseConfig.projectId;
  if (clientEmail && privateKey) {
    return normalizeServiceAccount({
      type: "service_account",
      project_id: projectId,
      client_email: clientEmail,
      private_key: privateKey,
    });
  }
  return null;
}

export function getAdminApp() {
  if (getApps().length) return getApps()[0];
  const serviceAccount = readServiceAccountFromEnv();
  if (!serviceAccount) return null;
  return initializeApp({
    credential: cert(serviceAccount),
    projectId: serviceAccount.project_id || firebaseConfig.projectId,
  });
}

/** Build / reuse an admin app from env or a provided service-account object. */
export function getAdminAuthFromServiceAccount(serviceAccountInput) {
  const fromEnv = getAdminAuth();
  if (fromEnv) return fromEnv;

  const serviceAccount = normalizeServiceAccount(serviceAccountInput);
  if (!serviceAccount) return null;

  const appName = `sa:${serviceAccount.client_email}`;
  const existing = getApps().find((app) => app.name === appName);
  const app = existing
    ? existing
    : initializeApp(
        {
          credential: cert(serviceAccount),
          projectId: serviceAccount.project_id || firebaseConfig.projectId,
        },
        appName
      );
  return getAuth(app);
}

export function getAdminAuth() {
  const app = getAdminApp();
  return app ? getAuth(app) : null;
}

export function getAdminDb() {
  const app = getAdminApp();
  return app ? getFirestore(app) : null;
}

export function hasAdminCredentials(serviceAccountInput) {
  return Boolean(readServiceAccountFromEnv() || normalizeServiceAccount(serviceAccountInput));
}
