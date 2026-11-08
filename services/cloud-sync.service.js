"use client";

import {
  COLLECTIONS,
  deleteCloudDoc,
  listCloudCollection,
  subscribeCloudCollection,
  subscribeCloudDoc,
  upsertCloudBatch,
  upsertCloudDoc,
} from "@/lib/firebase/cloud";
import { explodeLegacyVariantProducts } from "@/lib/article-family";
import { generateProductBarcode, isNumericBarcode } from "@/lib/barcode";
import { useDataStore } from "@/store/data.store";
import { useSettingsStore } from "@/store/settings.store";
import { useSyncStore } from "@/store/sync.store";

const explodedOnce = new Set();
const numericOnce = new Set();

/**
 * Only explode new BA* article parents (e.g. BA12) into one product per barcode.
 * Older catalogue parents stay as-is unless re-saved from the product form.
 */
function migrateExplodedProducts(rows) {
  const baParents = (rows || []).filter((product) => {
    const variants = Array.isArray(product.variants) ? product.variants : [];
    if (variants.length <= 1) return false;
    return /^BA\d+$/i.test(String(product.articleNumber || "").trim());
  });
  if (!baParents.length) return rows;

  const { dirty, deleteIds } = explodeLegacyVariantProducts(baParents);
  const key = deleteIds.slice().sort().join(",") || `ba${dirty.length}`;
  if ((dirty.length || deleteIds.length) && !explodedOnce.has(key)) {
    explodedOnce.add(key);
    if (dirty.length) {
      void upsertCloudBatch(COLLECTIONS.products, dirty).catch((error) =>
        console.error("explode BA variants", error)
      );
    }
    for (const id of deleteIds) {
      void deleteCloudDoc(COLLECTIONS.products, id).catch((error) =>
        console.error("delete BA parent", error)
      );
    }
  }

  const remove = new Set(deleteIds);
  const kept = (rows || []).filter((p) => !remove.has(p.id));
  const extras = dirty.filter((p) => !kept.some((k) => k.id === p.id));
  return [...kept, ...extras];
}

/** Convert letter SKU barcodes (BA12-02-S) → stable numeric EAN-13 for hardware scanners. */
function migrateNumericBarcodes(rows) {
  const dirty = [];
  const next = (rows || []).map((product) => {
    const article = String(product.articleNumber || "").trim();
    const barcode = String(product.barcode || "").trim();
    const needs =
      /[A-Za-z]/.test(barcode) ||
      /^0\d+$/.test(barcode) ||
      (!barcode && article);
    if (!needs) return product;
    const seed = article || barcode;
    const numeric = generateProductBarcode(seed);
    if (isNumericBarcode(barcode) && !barcode.startsWith("0") && barcode === numeric) {
      return product;
    }
    const variants = Array.isArray(product.variants) && product.variants.length
      ? product.variants.map((row, index) =>
          index === 0
            ? { ...row, barcode: numeric, sku: row.sku || article }
            : row
        )
      : [
          {
            color: String(product.color || "").split(",")[0].trim(),
            size: String(product.size || "").split(",")[0].trim(),
            sku: article,
            barcode: numeric,
            stock: Number(product.stock) || 0,
          },
        ];
    const fixed = { ...product, barcode: numeric, variants };
    if (!numericOnce.has(product.id)) {
      numericOnce.add(product.id);
      dirty.push(fixed);
    }
    return fixed;
  });
  if (dirty.length) {
    void upsertCloudBatch(COLLECTIONS.products, dirty).catch((error) =>
      console.error("numeric barcode migrate", error)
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
        (rows) =>
          useDataStore.getState().setProducts(migrateNumericBarcodes(migrateExplodedProducts(rows))),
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
