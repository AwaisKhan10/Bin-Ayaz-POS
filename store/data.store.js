"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { APP_CONFIG } from "@/config/app";
import { uniqueId } from "@/lib/utils";
import { applyBillTotal, cartTotals } from "@/lib/calculations";
import { applySaleStock, withVariantStock } from "@/lib/variants";
import { roundMoney } from "@/lib/currency";
import { barcodeCandidates, normalizeBarcode } from "@/lib/barcode";
import {
  productsFingerprint,
  salesFingerprint,
} from "@/lib/collection-fingerprint";
import {
  remainingQty,
  saleNetTotal,
  saleOriginalTotal,
  saleRefundedTotal,
  saleRemainingProfit,
} from "@/lib/sales";

const ACTIVITY_LIMIT = 150;
const NOTIFICATION_LIMIT = 80;

/** Debounce localStorage writes — full catalogue persist on every stock tick was janking POS. */
function createDebouncedStorage(delayMs = 500) {
  let timer = null;
  let pending = null;

  const flush = () => {
    if (!pending || typeof window === "undefined") return;
    const { name, value } = pending;
    pending = null;
    try {
      window.localStorage.setItem(name, value);
    } catch (error) {
      console.warn("persist write failed", error);
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
  }

  return {
    getItem: (name) => {
      if (typeof window === "undefined") return null;
      return window.localStorage.getItem(name);
    },
    setItem: (name, value) => {
      pending = { name, value };
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        flush();
      }, delayMs);
    },
    removeItem: (name) => {
      if (typeof window === "undefined") return;
      pending = null;
      if (timer) clearTimeout(timer);
      window.localStorage.removeItem(name);
    },
  };
}

function migrateUsers(users) {
  return clone(users ?? []).map((user) => ({
    ...user,
    status: user.status || "active",
    createdAt: user.createdAt || new Date().toISOString(),
    lastActiveAt: user.lastActiveAt || null,
  }));
}

function migrateSales(sales) {
  return clone(sales ?? []).map((sale) => {
    const returns = Array.isArray(sale.returns)
      ? sale.returns
      : sale.returns && typeof sale.returns === "object"
        ? Object.values(sale.returns)
        : [];
    return {
      ...sale,
      items: (sale.items ?? []).map((item) => ({
        ...item,
        originalPrice: item.originalPrice ?? item.unitPrice,
        returnedQty: item.returnedQty ?? 0,
      })),
      returns: returns.map((entry) => ({
        ...entry,
        items: Array.isArray(entry?.items)
          ? entry.items
          : entry?.items && typeof entry.items === "object"
            ? Object.values(entry.items)
            : [],
      })),
    };
  });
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
        set((state) => ({
          activity: [item, ...state.activity].slice(0, ACTIVITY_LIMIT),
        }));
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
      setProducts: (products) => {
        const next = Array.isArray(products) ? products : [];
        const current = get().products;
        if (current === next) return;
        if (productsFingerprint(current) === productsFingerprint(next)) return;
        set({ products: next });
      },
      setSales: (sales) => {
        const next = Array.isArray(sales) ? sales : [];
        const current = get().sales;
        if (current === next) return;
        if (salesFingerprint(current) === salesFingerprint(next)) return;
        set({ sales: next });
      },
      setCategories: (categories) => {
        const next = Array.isArray(categories) ? categories : [];
        const current = get().categories;
        if (
          current.length === next.length &&
          current.every((row, i) => row.id === next[i]?.id && row.name === next[i]?.name)
        ) {
          return;
        }
        set({ categories: next });
      },

      upsertCategory: (category) => {
        set((state) => {
          const exists = state.categories.some((c) => c.id === category.id);
          return {
            categories: exists
              ? state.categories.map((c) => (c.id === category.id ? { ...c, ...category } : c))
              : [...state.categories, { ...category }],
          };
        });
      },

      getProductByArticle: (query) => {
        const candidates = barcodeCandidates(query);
        if (!candidates.length) return null;
        const products = get().products;
        return (
          products.find((p) => {
            const article = normalizeBarcode(p.articleNumber);
            const barcode = normalizeBarcode(p.barcode);
            return candidates.some((c) => c === article || c === barcode);
          }) ?? null
        );
      },

      searchProducts: (query) => {
        const q = String(query || "").trim().toLowerCase();
        const products = get().products.filter((p) => p.status === "active");
        if (!q) return products;
        const needle = normalizeBarcode(q);
        return products.filter((p) => {
          const blob = [p.name, p.articleNumber, p.barcode, p.color, p.size, p.brand]
            .join(" ")
            .toLowerCase();
          if (blob.includes(q)) return true;
          if (!needle) return false;
          return (
            normalizeBarcode(p.articleNumber).includes(needle) ||
            normalizeBarcode(p.barcode).includes(needle) ||
            barcodeCandidates(p.barcode).some((c) => c === needle)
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
      storage: createJSONStorage(() => createDebouncedStorage(500)),
      partialize: (state) => ({
        products: state.products,
        categories: state.categories,
        users: state.users,
        sales: state.sales,
        activity: (state.activity ?? []).slice(0, ACTIVITY_LIMIT),
        notifications: (state.notifications ?? []).slice(0, NOTIFICATION_LIMIT),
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
