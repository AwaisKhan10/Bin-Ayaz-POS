"use client";

import { useEffect } from "react";
import { useI18n } from "@/i18n/provider";
import { useCartStore } from "@/store/cart.store";
import { useDataStore } from "@/store/data.store";
import { printSaleReceipt } from "@/lib/print-invoice";

/** Ctrl/Cmd+P anywhere → print last completed sale (POS-friendly). */
export function useReceiptPrintHotkey(enabled = true) {
  const { t } = useI18n();

  useEffect(() => {
    if (!enabled) return undefined;

    const onKey = (event) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (String(event.key || "").toLowerCase() !== "p") return;

      const saleId = useCartStore.getState().lastCompletedSaleId;
      if (!saleId) return;

      const store = useDataStore.getState();
      const raw = store.sales.find((item) => item.id === saleId);
      if (!raw) return;
      const sale = store.enrichSale(raw);

      event.preventDefault();
      event.stopPropagation();
      void printSaleReceipt({ sale, t, allowBrowserFallback: true });
    };

    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [enabled, t]);
}
