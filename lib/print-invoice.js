import { toast } from "sonner";
import { useSettingsStore } from "@/store/settings.store";
import { buildThermalReceiptDocument } from "@/lib/thermal-receipt-html";
import { printReceiptDocument } from "@/lib/print-document";
import { receiptLabels } from "@/lib/download-receipt";
import { buildEscPosReceipt } from "@/lib/escpos-receipt";
import {
  isDirectUsbPrintReady,
  printBytesToUsbPrinter,
} from "@/lib/usb-thermal-printer";

function receiptStyle() {
  const style = useSettingsStore.getState().settings?.defaultReceiptStyle;
  return style === "a4" ? "a4" : "thermal";
}

function buildLabels(t, paymentMethod) {
  return {
    ...receiptLabels(t, paymentMethod),
    originalPrice: t("sales.originalPrice"),
    sellingPrice: t("sales.sellingPrice"),
    returned: t("sales.returned"),
    refund: t("sales.refund"),
  };
}

function printViaBrowser({ sale, t }) {
  const settings = useSettingsStore.getState().settings;
  const style = receiptStyle();
  const labels = buildLabels(t, sale.paymentMethod);
  printReceiptDocument(buildThermalReceiptDocument(sale, settings, labels, style), { style });
}

/**
 * Print a sale.
 * - Tries Direct USB first when enabled (no Chrome screen).
 * - If USB is not authorized yet, falls back to browser print so sale never blocks.
 * - Shows a short loading toast for better UX.
 */
export async function printSaleReceipt({ sale, t, quiet = false } = {}) {
  if (typeof document === "undefined" || !sale || typeof t !== "function") {
    return { ok: false, method: "none" };
  }

  const settings = useSettingsStore.getState().settings;
  const preferUsb = settings.printMethod !== "browser";
  const labels = buildLabels(t, sale.paymentMethod);
  const loadingId = quiet ? null : toast.loading(t("invoice.printing"));

  const done = (result) => {
    if (loadingId != null) {
      if (result.ok && result.method === "usb") {
        toast.success(t("invoice.printedDirect"), { id: loadingId });
      } else if (result.ok) {
        toast.dismiss(loadingId);
      } else {
        toast.error(t("invoice.printFailed"), { id: loadingId });
      }
    }
    return result;
  };

  if (preferUsb) {
    try {
      const ready = await isDirectUsbPrintReady();
      if (ready) {
        const bytes = buildEscPosReceipt(sale, settings, labels);
        await printBytesToUsbPrinter(bytes);
        return done({ ok: true, method: "usb" });
      }
    } catch (error) {
      console.warn("usb print failed, falling back to browser", error);
    }
  }

  try {
    printViaBrowser({ sale, t });
    return done({ ok: true, method: "browser" });
  } catch (error) {
    console.error("browser print failed", error);
    return done({ ok: false, method: "browser", error: "printFailed" });
  }
}

/** After Complete Sale — print with loading; USB if ready, else browser (never blocks). */
export async function autoPrintSaleReceipt({ sale, t }) {
  if (!sale || typeof t !== "function") return;
  const settings = useSettingsStore.getState().settings;
  if (settings.autoPrintOnComplete === false) return;
  window.setTimeout(() => {
    void printSaleReceipt({ sale, t });
  }, 150);
}

/** Settings test print. */
export async function printSetupSampleReceipt(t) {
  if (typeof t !== "function") return { ok: false };
  const sample = {
    invoiceNumber: "BA-SETUP",
    createdAt: new Date().toISOString(),
    cashier: { name: "Setup" },
    salesman: { name: "—" },
    paymentMethod: "cash",
    cashReceived: 0,
    showOriginalPrice: false,
    itemsSubtotal: 1000,
    totalDiscount: 0,
    grandTotal: 1000,
    items: [
      {
        name: "Alignment test item",
        articleNumber: "TEST-001",
        color: "—",
        size: "—",
        quantity: 1,
        unitPrice: 1000,
        originalPrice: 1000,
        returnedQty: 0,
      },
    ],
  };
  return printSaleReceipt({ sale: sample, t });
}

export function printInvoice() {
  console.warn("printInvoice() is deprecated. Use printSaleReceipt({ sale, t }).");
}
