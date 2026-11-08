"use client";

import {
  COLLECTIONS,
  listCloudCollection,
  subscribeCloudCollection,
  subscribeCloudDoc,
  upsertCloudBatch,
  upsertCloudDoc,
} from "@/lib/firebase/cloud";
import { enrichVariantMatrix } from "@/lib/variant-codes";
import { useDataStore } from "@/store/data.store";
import { useSettingsStore } from "@/store/settings.store";
import { useSyncStore } from "@/store/sync.store";

const repairedBarcodeIds = new Set();

/** One-time migrate legacy numeric variant barcodes → SKU so scan matches print. */
function repairProductVariantBarcodes(rows) {
  const next = [];
  const dirty = [];
  for (const product of rows || []) {
    const colors = Array.isArray(product.colors) ? product.colors : [];
    const sizes = Array.isArray(product.sizes) ? product.sizes : [];
    const variants = Array.isArray(product.variants) ? product.variants : [];
    if (!colors.length || !sizes.length || !variants.length) {
      next.push(product);
      continue;
    }
    const needs =
      variants.some((row) => /^\d+$/.test(String(row.barcode || "").trim())) ||
      variants.some((row) => !String(row.sku || "").trim());
    if (!needs) {
      next.push(product);
      continue;
    }
    const fixed = enrichVariantMatrix(product.articleNumber, colors, sizes, variants);
    const repaired = {
      ...product,
      variants: fixed,
      barcode: fixed[0]?.barcode || product.barcode,
    };
    next.push(repaired);
    if (!repairedBarcodeIds.has(product.id)) {
      repairedBarcodeIds.add(product.id);
      dirty.push(repaired);
    }
  }
  if (dirty.length) {
    void upsertCloudBatch(COLLECTIONS.products, dirty).catch((error) =>
      console.error("variant barcode repair", error)
    );
  }
  return next;
}

const DEFAULT_CATEGORIES = [
  { id: "cat_general", name: "General", nameUr: "جنرل", color: "#C4A035" },
  { id: "cat_jackets", name: "Jackets & Coats", nameUr: "جیکٹس اور کوٹ", color: "#1C1C1C" },
  { id: "cat_shirts", name: "Shirts", nameUr: "شرٹس", color: "#6B5344" },
  { id: "cat_trousers", name: "Trousers", nameUr: "پتلون", color: "#5C5346" },
  { id: "cat_accessories", name: "Accessories", nameUr: "ایکسیسریز", color: "#8A7340" },
];

let started = false;
let unsubscribers = [];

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
        (rows) => useDataStore.getState().setProducts(repairProductVariantBarcodes(rows)),
        (error) => console.error("products sync", error)
      )
    );
    unsubscribers.push(
      subscribeCloudCollection(
        COLLECTIONS.sales,
        (rows) => {
          const sorted = [...rows].sort(
            (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
          );
          useDataStore.getState().setSales(sorted);
        },
        (error) => console.error("sales sync", error)
      )
    );
    unsubscribers.push(
      subscribeCloudCollection(
        COLLECTIONS.categories,
        (rows) => useDataStore.getState().setCategories(rows.length ? rows : DEFAULT_CATEGORIES),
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
