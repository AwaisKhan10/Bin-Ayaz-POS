"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { APP_CONFIG } from "@/config/app";
import { uniqueId } from "@/lib/utils";
import { applyBillTotal, cartTotals } from "@/lib/calculations";
import { applySaleStock, withVariantStock } from "@/lib/variants";
import { roundMoney } from "@/lib/currency";
import { barcodeCandidates, normalizeBarcode } from "@/lib/barcode";
import {
  remainingQty,
  saleNetTotal,
  saleOriginalTotal,
  saleRefundedTotal,
  saleRemainingProfit,
} from "@/lib/sales";

function migrateUsers(users) {
  return clone(users ?? []).map((user) => ({
    ...user,
    status: user.status || "active",
    createdAt: user.createdAt || new Date().toISOString(),
    lastActiveAt: user.lastActiveAt || null,
  }));
}

function migrateSales(sales) {
  return clone(sales ?? []).map((sale) => ({
    ...sale,
    items: (sale.items ?? []).map((item) => ({
      ...item,
      originalPrice: item.originalPrice ?? item.unitPrice,
      returnedQty: item.returnedQty ?? 0,
    })),
    returns: sale.returns ?? [],
  }));
}

function clone(data) {
  return JSON.parse(JSON.stringify(data));
}

const EMPTY_DATA = {
  products: [],
  categories: [],
  users: [],
  sales: [],
  activity: [],
  notifications: [],
};

export const useDataStore = create(
  persist(
    (set, get) => ({
      ...clone(EMPTY_DATA),
      hydrated: false,
      setHydrated: (hydrated) => set({ hydrated }),

      logActivity: (entry) => {
        const item = {
          id: uniqueId("act"),
          createdAt: new Date().toISOString(),
          ip: "192.168.1.22",
          device: "POS Terminal · Chrome",
          ...entry,
        };
        set((state) => ({ activity: [item, ...state.activity] }));
        return item;
      },

      upsertProduct: (product) => {
        set((state) => {
          const exists = state.products.some((p) => p.id === product.id);
          const next = exists
            ? state.products.map((p) => (p.id === product.id ? { ...p, ...product } : p))
            : [{ ...product }, ...state.products];
          return { products: next };
        });
      },

      removeProduct: (id) => {
        set((state) => ({ products: state.products.filter((p) => p.id !== id) }));
      },

      adjustStock: (id, stock) => {
        set((state) => ({
          products: state.products.map((p) =>
            p.id === id ? { ...p, stock, updatedAt: new Date().toISOString() } : p
          ),
        }));
      },

      setVariantStock: (id, rows) => {
        set((state) => ({
          products: state.products.map((p) => (p.id === id ? withVariantStock(p, rows) : p)),
        }));
      },

      reduceStockForSale: (items) => {
        set((state) => ({
          products: state.products.map((p) => {
            const lines = items.filter((line) => line.productId === p.id);
            if (!lines.length) return p;
            return applySaleStock(p, lines, "reduce");
          }),
        }));
      },

      restoreStockForReturn: (items) => {
        set((state) => ({
          products: state.products.map((p) => {
            const lines = items.filter((line) => line.productId === p.id);
            if (!lines.length) return p;
            return applySaleStock(p, lines, "restore");
          }),
        }));
      },

      addSale: (sale) => {
        set((state) => ({ sales: [sale, ...state.sales] }));
      },

      updateSale: (id, patch) => {
        set((state) => ({
          sales: state.sales.map((sale) => {
            if (sale.id !== id) return sale;
            return typeof patch === "function" ? patch(sale) : { ...sale, ...patch };
          }),
        }));
      },

      removeSale: (id) => {
        set((state) => ({ sales: state.sales.filter((sale) => sale.id !== id) }));
      },

      migratePersisted: () => {
        set((state) => ({
          users: migrateUsers(state.users),
          sales: migrateSales(state.sales),
        }));
      },

      resetBusinessData: () => {
        set({ ...clone(EMPTY_DATA) });
      },

      upsertUser: (user) => {
        set((state) => {
          const exists = state.users.some((u) => u.id === user.id);
          return {
            users: exists
              ? state.users.map((u) => (u.id === user.id ? { ...u, ...user } : u))
              : [{ ...user }, ...state.users],
          };
        });
      },

      setUsers: (users) => set({ users: Array.isArray(users) ? users : [] }),
      removeUser: (id) => {
        set((state) => ({ users: state.users.filter((u) => u.id !== id) }));
      },
      setProducts: (products) => set({ products: Array.isArray(products) ? products : [] }),
      setSales: (sales) => set({ sales: Array.isArray(sales) ? sales : [] }),
      setCategories: (categories) => set({ categories: Array.isArray(categories) ? categories : [] }),

      getProductByArticle: (query) => {
        return get().findScanMatch(query)?.product ?? null;
      },

      /**
       * Scan / type lookup — match product barcode, article, OR any variant barcode/sku.
       * Does not rewrite stored barcodes.
       */
      findScanMatch: (query) => {
        const raw = String(query || "").trim();
        if (!raw) return null;
        const candidates = barcodeCandidates(raw);
        if (!candidates.length) return null;
        const products = get().products;
        const needle = normalizeBarcode(raw);

        const hits = (value) => {
          const list = barcodeCandidates(value);
          return list.some((c) => candidates.includes(c));
        };

        // 1) Exact variant barcode / sku (keeps old printed colour×size labels working).
        for (const product of products) {
          for (const row of product.variants || []) {
            if (hits(row.barcode) || hits(row.sku)) {
              return {
                product,
                variant: row,
                color: row.color,
                size: row.size,
              };
            }
          }
        }

        // 2) Product barcode / article number / articleBase.
        for (const product of products) {
          if (
            hits(product.barcode) ||
            hits(product.articleNumber) ||
            hits(product.articleBase)
          ) {
            const rows = Array.isArray(product.variants) ? product.variants : [];
            if (rows.length === 1) {
              return {
                product,
                variant: rows[0],
                color: rows[0].color,
                size: rows[0].size,
              };
            }
            const color = String(product.color || "").split(",")[0].trim();
            const size = String(product.size || "").split(",")[0].trim();
            if (color && size && !String(product.color || "").includes(",")) {
              return { product, variant: null, color, size };
            }
            return { product, variant: null, color: null, size: null };
          }
        }

        // 3) Soft article contains (typed short codes).
        const soft =
          products.find((p) => {
            const article = normalizeBarcode(p.articleNumber);
            return article && (article === needle || article.includes(needle) || needle.includes(article));
          }) ?? null;
        if (!soft) return null;
        return { product: soft, variant: null, color: null, size: null };
      },

      searchProducts: (query) => {
        const q = String(query || "").trim().toLowerCase();
        const products = get().products.filter((p) => p.status === "active");
        if (!q) return products;
        const needle = normalizeBarcode(q);
        return products.filter((p) => {
          const variantBlob = (p.variants || [])
            .map((row) => [row.barcode, row.sku, row.color, row.size].join(" "))
            .join(" ");
          const blob = [p.name, p.articleNumber, p.articleBase, p.barcode, p.color, p.size, p.brand, variantBlob]
            .join(" ")
            .toLowerCase();
          if (blob.includes(q)) return true;
          if (!needle) return false;
          if (
            normalizeBarcode(p.articleNumber).includes(needle) ||
            normalizeBarcode(p.barcode).includes(needle) ||
            barcodeCandidates(p.barcode).some((c) => c === needle)
          ) {
            return true;
          }
          return (p.variants || []).some(
            (row) =>
              normalizeBarcode(row.barcode) === needle ||
              normalizeBarcode(row.sku) === needle ||
              barcodeCandidates(row.barcode).some((c) => c === needle)
          );
        });
      },

      enrichSale: (sale) => {
        const users = get().users;
        const totals = applyBillTotal(
          cartTotals(sale.items, sale.orderDiscount, sale.taxPercent),
          sale.billTotal,
          sale.taxPercent
        );
        const originalTotal = saleOriginalTotal(sale.items);
        const refundedTotal = saleRefundedTotal(sale);
        const cashier = users.find((u) => u.id === sale.cashierId) ?? null;
        const salesman = users.find((u) => u.id === sale.salesmanId) ?? null;
        return {
          ...sale,
          ...totals,
          originalTotal,
          priceDifference: roundMoney(originalTotal - totals.taxable),
          refundedTotal,
          netTotal: saleNetTotal(sale, totals),
          remainingQuantity: (sale.items ?? []).reduce((sum, item) => sum + remainingQty(item), 0),
          profit: saleRemainingProfit(sale.items),
          cashier: cashier || (sale.cashierName ? { id: sale.cashierId, name: sale.cashierName } : null),
          salesman:
            salesman ||
            (sale.salesmanName
              ? { id: sale.salesmanId, name: sale.salesmanName, code: sale.salesmanCode }
              : null),
        };
      },
    }),
    {
      name: `${APP_CONFIG.storagePrefix}-data`,
      version: 3,
      skipHydration: true,
      partialize: (state) => ({
        products: state.products,
        categories: state.categories,
        users: state.users,
        sales: state.sales,
        activity: state.activity,
        notifications: state.notifications,
      }),
      migrate: () => ({
        products: [],
        categories: [],
        users: [],
        sales: [],
        activity: [],
        notifications: [],
      }),
      onRehydrateStorage: () => (state) => {
        state?.migratePersisted?.();
        state?.setHydrated(true);
      },
    }
  )
);
