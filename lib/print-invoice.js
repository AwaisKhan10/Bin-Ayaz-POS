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

/** Prefer USB direct print (no Chrome dialog). Falls back only if allowed. */
export async function printSaleReceipt({ sale, t, allowBrowserFallback = true } = {}) {
  if (typeof document === "undefined" || !sale || typeof t !== "function") {
    return { ok: false, method: "none" };
  }

  const settings = useSettingsStore.getState().settings;
  const method = settings.printMethod === "browser" ? "browser" : "usb";
  const labels = buildLabels(t, sale.paymentMethod);

  if (method === "usb") {
    try {
      const ready = await isDirectUsbPrintReady();
      if (ready) {
        const bytes = buildEscPosReceipt(sale, settings, labels);
        await printBytesToUsbPrinter(bytes);
        return { ok: true, method: "usb" };
      }
      if (!allowBrowserFallback) {
        return { ok: false, method: "usb", error: "usbNotConnected" };
      }
    } catch (error) {
      console.warn("usb print failed", error);
      if (!allowBrowserFallback) {
        return { ok: false, method: "usb", error: error?.message || "usbFailed" };
      }
    }
  }

  if (!allowBrowserFallback && method === "usb") {
    return { ok: false, method: "usb", error: "usbNotConnected" };
  }

  printViaBrowser({ sale, t });
  return { ok: true, method: "browser" };
}

/** After Complete Sale — USB silent print; never open Chrome dialog when USB mode. */
export async function autoPrintSaleReceipt({ sale, t }) {
  if (!sale || typeof t !== "function") return;
  const settings = useSettingsStore.getState().settings;
  if (settings.autoPrintOnComplete === false) return;

  const method = settings.printMethod === "browser" ? "browser" : "usb";
  window.setTimeout(async () => {
    const result = await printSaleReceipt({
      sale,
      t,
      allowBrowserFallback: method === "browser",
    });
    if (!result.ok && method === "usb") {
      const { toast } = await import("sonner");
      toast.error(t("settings.usbPrintNeeded"));
    }
  }, 120);
}

/** Settings test print — uses USB when connected, else browser setup dialog. */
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
  return printSaleReceipt({ sale: sample, t, allowBrowserFallback: true });
}

export function printInvoice() {
  console.warn("printInvoice() is deprecated. Use printSaleReceipt({ sale, t }).");
}
