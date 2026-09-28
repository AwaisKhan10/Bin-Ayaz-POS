"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { APP_CONFIG } from "@/config/app";
import { PRODUCTS } from "@/mock/products";
import { CATEGORIES } from "@/mock/categories";
import { USERS } from "@/mock/users";
import { SALES } from "@/mock/sales";
import { ACTIVITY, NOTIFICATIONS } from "@/mock/activity";
import { uniqueId } from "@/lib/utils";
import { applyBillTotal, cartTotals } from "@/lib/calculations";
import { applySaleStock, withVariantStock } from "@/lib/variants";
import { roundMoney } from "@/lib/currency";
import {
  remainingQty,
  saleNetTotal,
  saleOriginalTotal,
  saleRefundedTotal,
  saleRemainingProfit,
} from "@/lib/sales";

function migrateUsers(users) {
  const next = clone(users ?? []);
  const patched = next.map((user) => {
    if (user.id === "usr_salesman" && !user.code) return { ...user, code: "22" };
    if (user.id === "usr_salesman_2") {
      return {
        ...user,
        code: user.code || "33",
        name: user.name === "Hamza" ? "Faizan" : user.name,
        email: user.email === "hamza.sales@binayaz.com" ? "faizan@binayaz.com" : user.email,
      };
    }
    return user;
  });
  if (
    !patched.some((user) => user.id === "usr_salesman_talha") &&
    !patched.some((user) => String(user.code || "") === "11")
  ) {
    const talha = USERS.find((user) => user.id === "usr_salesman_talha");
    if (talha) {
      const index = patched.findIndex((user) => user.role === "salesman");
      if (index >= 0) patched.splice(index, 0, clone(talha));
      else patched.push(clone(talha));
    }
  }
  return patched;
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

export const useDataStore = create(
  persist(
    (set, get) => ({
      products: clone(PRODUCTS),
      categories: clone(CATEGORIES),
      users: clone(USERS),
      sales: clone(SALES),
      activity: clone(ACTIVITY),
      notifications: clone(NOTIFICATIONS),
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

      migratePersisted: () => {
        set((state) => ({
          users: migrateUsers(state.users),
          sales: migrateSales(state.sales),
        }));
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

      getProductByArticle: (query) => {
        const q = String(query || "").trim().toLowerCase();
        if (!q) return null;
        return (
          get().products.find(
            (p) =>
              p.articleNumber.toLowerCase() === q ||
              p.barcode.toLowerCase() === q
          ) ?? null
        );
      },

      searchProducts: (query) => {
        const q = String(query || "").trim().toLowerCase();
        const products = get().products.filter((p) => p.status === "active");
        if (!q) return products;
        return products.filter((p) =>
          [p.name, p.articleNumber, p.barcode, p.color, p.size, p.brand]
            .join(" ")
            .toLowerCase()
            .includes(q)
        );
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
      skipHydration: true,
      partialize: (state) => ({
        products: state.products,
        categories: state.categories,
        users: state.users,
        sales: state.sales,
        activity: state.activity,
        notifications: state.notifications,
      }),
      onRehydrateStorage: () => (state) => {
        state?.migratePersisted?.();
        state?.setHydrated(true);
      },
    }
  )
);
