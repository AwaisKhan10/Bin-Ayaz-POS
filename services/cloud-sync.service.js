"use client";

import {
  COLLECTIONS,
  listCloudCollection,
  subscribeCloudCollection,
  subscribeCloudDoc,
  upsertCloudBatch,
  upsertCloudDoc,
} from "@/lib/firebase/cloud";
import {
  categoriesFingerprint,
  productsFingerprint,
  salesFingerprint,
} from "@/lib/collection-fingerprint";
import { useDataStore } from "@/store/data.store";
import { useSettingsStore } from "@/store/settings.store";
import { useSyncStore } from "@/store/sync.store";

let lastProductsFp = "";
let lastSalesFp = "";
let lastCategoriesFp = "";

const DEFAULT_CATEGORIES = [
  { id: "cat_general", name: "General", nameUr: "جنرل", color: "#C81E2B" },
  { id: "cat_jackets", name: "Jackets & Coats", nameUr: "جیکٹس اور کوٹ", color: "#1C1C1C" },
  { id: "cat_shirts", name: "Shirts", nameUr: "شرٹس", color: "#8A6A4F" },
  { id: "cat_trousers", name: "Trousers", nameUr: "پتلون", color: "#5C564E" },
  { id: "cat_accessories", name: "Accessories", nameUr: "ایکسیسریز", color: "#7A3E48" },
];

let started = false;
let unsubscribers = [];

/** Higher score = more complete return data (prefer local mid-write over stale cloud). */
function returnFreshnessScore(sale) {
  const returns = Array.isArray(sale?.returns)
    ? sale.returns
    : sale?.returns && typeof sale.returns === "object"
      ? Object.values(sale.returns)
      : [];
  const returnRows = returns.length;
  const returnItemRows = returns.reduce((sum, entry) => {
    const items = Array.isArray(entry?.items)
      ? entry.items
      : entry?.items && typeof entry.items === "object"
        ? Object.values(entry.items)
        : [];
    return sum + items.length;
  }, 0);
  const returnQty = returns.reduce((sum, entry) => {
    const items = Array.isArray(entry?.items)
      ? entry.items
      : entry?.items && typeof entry.items === "object"
        ? Object.values(entry.items)
        : [];
    return sum + items.reduce((qty, item) => qty + (Number(item?.quantity) || 0), 0);
  }, 0);
  const itemReturnedQty = (sale?.items ?? []).reduce(
    (sum, item) => sum + (Number(item?.returnedQty) || 0),
    0
  );
  const statusBoost =
    sale?.status === "returned" ? 50 : sale?.status === "partially_returned" ? 25 : 0;
  return returnRows * 1000 + returnItemRows * 100 + returnQty * 10 + itemReturnedQty + statusBoost;
}

function stop() {
  for (const unsub of unsubscribers) {
    try {
      unsub();
    } catch {
      // ignore
    }
  }
  unsubscribers = [];
  started = false;
  lastProductsFp = "";
  lastSalesFp = "";
  lastCategoriesFp = "";
  useSyncStore.getState().setBootstrapped(false);
}

async function pushLocalIfCloudEmpty() {
  const local = useDataStore.getState();
  const [cloudProducts, cloudSales, cloudCategories] = await Promise.all([
    listCloudCollection(COLLECTIONS.products),
    listCloudCollection(COLLECTIONS.sales),
    listCloudCollection(COLLECTIONS.categories),
  ]);

  if (!cloudCategories.length) {
    const seed = local.categories.length ? local.categories : DEFAULT_CATEGORIES;
    await upsertCloudBatch(COLLECTIONS.categories, seed);
  }
  if (!cloudProducts.length && local.products.length) {
    await upsertCloudBatch(COLLECTIONS.products, local.products);
  }
  if (!cloudSales.length && local.sales.length) {
    await upsertCloudBatch(COLLECTIONS.sales, local.sales);
  }

  const settings = useSettingsStore.getState().settings;
  await upsertCloudDoc(COLLECTIONS.settings, "app", settings);
}

export const cloudSyncService = {
  async start() {
    if (started || typeof window === "undefined") return stop;
    started = true;

    const onOnline = () => useSyncStore.getState().setOnline(true);
    const onOffline = () => useSyncStore.getState().setOnline(false);
    useSyncStore.getState().setOnline(navigator.onLine);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    unsubscribers.push(() => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    });

    try {
      await pushLocalIfCloudEmpty();
    } catch (error) {
      console.warn("offline bootstrap deferred", error?.message || error);
    }

    unsubscribers.push(
      subscribeCloudCollection(
        COLLECTIONS.products,
        // Never rewrite barcodes on sync — printed labels must keep matching Firestore.
        (rows) => {
          const fp = productsFingerprint(rows);
          if (fp === lastProductsFp) return;
          lastProductsFp = fp;
          useDataStore.getState().setProducts(rows);
        },
        (error) => console.error("products sync", error)
      )
    );
    unsubscribers.push(
      subscribeCloudCollection(
        COLLECTIONS.sales,
        (rows) => {
          const local = useDataStore.getState().sales;
          const localById = new Map((local ?? []).map((sale) => [sale.id, sale]));
          // Keep a fresher local return if a stale cloud snapshot arrives mid-write.
          const merged = (rows ?? []).map((remote) => {
            const loc = localById.get(remote.id);
            if (!loc) return remote;
            if (returnFreshnessScore(loc) > returnFreshnessScore(remote)) return loc;
            return remote;
          });
          const sorted = [...merged].sort(
            (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
          );
          const fp = salesFingerprint(sorted);
          if (fp === lastSalesFp) return;
          lastSalesFp = fp;
          useDataStore.getState().setSales(sorted);
        },
        (error) => console.error("sales sync", error)
      )
    );
    unsubscribers.push(
      subscribeCloudCollection(
        COLLECTIONS.categories,
        (rows) => {
          const next = rows.length ? rows : DEFAULT_CATEGORIES;
          const fp = categoriesFingerprint(next);
          if (fp === lastCategoriesFp) return;
          lastCategoriesFp = fp;
          useDataStore.getState().setCategories(next);
        },
        (error) => console.error("categories sync", error)
      )
    );
    unsubscribers.push(
      subscribeCloudDoc(
        COLLECTIONS.settings,
        "app",
        (data) => {
          if (!data) return;
          const { id: _id, ...settings } = data;
          useSettingsStore.getState().replaceSettings(settings);
        },
        (error) => console.error("settings sync", error)
      )
    );

    useSyncStore.getState().setBootstrapped(true);
    return stop;
  },

  stop,

  async saveProduct(product) {
    useDataStore.getState().upsertProduct(product);
    await upsertCloudDoc(COLLECTIONS.products, product.id, product);
    return product;
  },

  async saveCategory(category) {
    useDataStore.getState().upsertCategory(category);
    await upsertCloudDoc(COLLECTIONS.categories, category.id, category);
    return category;
  },

  async removeProduct(id) {
    useDataStore.getState().removeProduct(id);
    const { deleteCloudDoc } = await import("@/lib/firebase/cloud");
    await deleteCloudDoc(COLLECTIONS.products, id);
  },

  async saveSale(sale) {
    useDataStore.getState().addSale(sale);
    await upsertCloudDoc(COLLECTIONS.sales, sale.id, sale);
    return sale;
  },

  async updateSale(id, patch) {
    useDataStore.getState().updateSale(id, patch);
    const sale = useDataStore.getState().sales.find((item) => item.id === id);
    if (sale) await upsertCloudDoc(COLLECTIONS.sales, id, sale);
    return sale;
  },

  async saveSettings(patch) {
    useSettingsStore.getState().updateSettings(patch);
    const settings = useSettingsStore.getState().settings;
    await upsertCloudDoc(COLLECTIONS.settings, "app", settings);
    return settings;
  },
};
