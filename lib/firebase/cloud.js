"use client";

import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  deleteDoc,
  waitForPendingWrites,
  writeBatch,
  runTransaction,
} from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client";
import { useSyncStore } from "@/store/sync.store";

export const COLLECTIONS = {
  products: "products",
  sales: "sales",
  categories: "categories",
  settings: "settings",
  users: "users",
};

/** Firestore rejects `undefined` — strip recursively. */
export function sanitizeForFirestore(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForFirestore(item)).filter((item) => item !== undefined);
  }
  if (typeof value === "object" && !(value instanceof Date)) {
    const out = {};
    for (const [key, nested] of Object.entries(value)) {
      if (nested === undefined) continue;
      const cleaned = sanitizeForFirestore(nested);
      if (cleaned !== undefined) out[key] = cleaned;
    }
    return out;
  }
  return value;
}

let pendingWaitTimer = null;

function trackPending(promise) {
  useSyncStore.getState().beginWrite();
  return Promise.resolve(promise)
    .finally(() => {
      useSyncStore.getState().endWrite();
      // Debounce — avoid waitForPendingWrites + sync UI thrash on burst writes (sale + stock).
      if (pendingWaitTimer) clearTimeout(pendingWaitTimer);
      pendingWaitTimer = setTimeout(() => {
        pendingWaitTimer = null;
        waitForPendingWrites(getFirebaseDb())
          .then(() => {
            useSyncStore.getState().setSource({ fromCache: false, hasPendingWrites: false });
          })
          .catch(() => {});
      }, 250);
    });
}

export async function upsertCloudDoc(collectionName, id, data) {
  const ref = doc(getFirebaseDb(), collectionName, id);
  return trackPending(setDoc(ref, sanitizeForFirestore({ ...data, id }), { merge: true }));
}

function padInvoice(n) {
  return String(n).padStart(5, "0");
}

/**
 * Atomically reserve the next invoice number in settings/app.
 * `floor` is max(local counter, 1 + highest sequence already used in local sales).
 * Returns null when offline / transaction fails — caller must allocate locally.
 */
export async function allocateNextInvoiceNumber({ prefix = "BA", floor = 1 } = {}) {
  const db = getFirebaseDb();
  const ref = doc(db, COLLECTIONS.settings, "app");
  const safeFloor = Math.max(1, Number(floor) || 1);
  return trackPending(
    runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.exists() ? snap.data() : {};
      const invoicePrefix = String(data.invoicePrefix || prefix || "BA").trim() || "BA";
      const cloudNext = Math.max(1, Number(data.nextInvoiceNumber) || 1);
      const next = Math.max(cloudNext, safeFloor);
      tx.set(
        ref,
        sanitizeForFirestore({
          id: "app",
          invoicePrefix,
          nextInvoiceNumber: next + 1,
        }),
        { merge: true }
      );
      return {
        invoiceNumber: `${invoicePrefix}-${padInvoice(next)}`,
        nextInvoiceNumber: next + 1,
        invoicePrefix,
      };
    })
  );
}

export async function deleteCloudDoc(collectionName, id) {
  return trackPending(deleteDoc(doc(getFirebaseDb(), collectionName, id)));
}

export async function upsertCloudBatch(collectionName, items) {
  if (!items?.length) return;
  const db = getFirebaseDb();
  const chunkSize = 400;
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const item of chunk) {
      if (!item?.id) continue;
      batch.set(doc(db, collectionName, item.id), sanitizeForFirestore({ ...item, id: item.id }), {
        merge: true,
      });
    }
    await trackPending(batch.commit());
  }
}

export async function listCloudCollection(collectionName) {
  const snap = await getDocs(collection(getFirebaseDb(), collectionName));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }));
}

/**
 * Subscribe to a collection. Metadata-only updates are ignored so POS does not
 * re-render / re-persist the whole catalogue on every pending-write flip.
 */
export function subscribeCloudCollection(collectionName, onChange, onError) {
  return onSnapshot(
    collection(getFirebaseDb(), collectionName),
    (snap) => {
      const fromCache = snap.metadata.fromCache;
      const hasPending = snap.metadata.hasPendingWrites;
      useSyncStore.getState().setSource({ fromCache, hasPendingWrites: hasPending });
      const rows = snap.docs.map((item) => ({ id: item.id, ...item.data() }));
      onChange(rows, { fromCache, hasPending });
    },
    onError
  );
}

export function subscribeCloudDoc(collectionName, id, onChange, onError) {
  return onSnapshot(
    doc(getFirebaseDb(), collectionName, id),
    (snap) => {
      if (!snap.exists()) {
        onChange(null, { fromCache: snap.metadata.fromCache });
        return;
      }
      onChange({ id: snap.id, ...snap.data() }, { fromCache: snap.metadata.fromCache });
    },
    onError
  );
}
