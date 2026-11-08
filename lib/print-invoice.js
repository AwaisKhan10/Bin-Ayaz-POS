import { toast } from "sonner";
import { useSettingsStore } from "@/store/settings.store";
import { buildThermalReceiptDocument } from "@/lib/thermal-receipt-html";
import { printReceiptDocument } from "@/lib/print-document";
import { receiptLabels } from "@/lib/download-receipt";
import { buildEscPosReceipt } from "@/lib/escpos-receipt";
import {
  ensureUsbPrinterLinked,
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

function prefersUsb() {
  return useSettingsStore.getState().settings?.printMethod !== "browser";
}

/**
 * Call at the START of a click handler (before other awaits) so Chrome
 * still allows the USB device picker — then Complete Sale / Print is silent.
 */
export async function prepareDirectPrint(t) {
  if (!prefersUsb()) return { ok: true, method: "browser" };
  try {
    await ensureUsbPrinterLinked({ prompt: true });
    return { ok: true, method: "usb" };
  } catch (error) {
    if (error?.name === "NotFoundError") {
      toast.error(t("settings.usbPickRequired"));
      return { ok: false, method: "usb", error: "cancelled" };
    }
    console.warn("prepareDirectPrint", error);
    toast.error(t("settings.usbConnectFail"));
    return { ok: false, method: "usb", error: error?.message || "usbFailed" };
  }
}

/**
 * Direct USB print (no Chrome screen) when Settings → Direct USB.
 * Browser print only if Settings → Browser print screen.
 */
export async function printSaleReceipt({ sale, t, promptUsb = false } = {}) {
  if (typeof document === "undefined" || !sale || typeof t !== "function") {
    return { ok: false, method: "none" };
  }

  const settings = useSettingsStore.getState().settings;
  const labels = buildLabels(t, sale.paymentMethod);
  const loadingId = toast.loading(t("invoice.printing"));

  const finish = (result) => {
    if (result.ok && result.method === "usb") {
      toast.success(t("invoice.printedDirect"), { id: loadingId });
    } else if (result.ok && result.method === "browser") {
      toast.dismiss(loadingId);
    } else {
      toast.error(t("invoice.printFailed"), { id: loadingId });
    }
    return result;
  };

  if (prefersUsb()) {
    try {
      if (promptUsb || !(await isDirectUsbPrintReady())) {
        await ensureUsbPrinterLinked({ prompt: true });
      }
      const bytes = buildEscPosReceipt(sale, settings, labels);
      await printBytesToUsbPrinter(bytes);
      return finish({ ok: true, method: "usb" });
    } catch (error) {
      console.warn("usb print", error);
      if (error?.name === "NotFoundError") {
        toast.error(t("settings.usbPickRequired"), { id: loadingId });
        return { ok: false, method: "usb", error: "cancelled" };
      }
      toast.error(t("settings.usbClaimFail"), { id: loadingId });
      return { ok: false, method: "usb", error: error?.message || "usbFailed" };
    }
  }

  try {
    printViaBrowser({ sale, t });
    return finish({ ok: true, method: "browser" });
  } catch (error) {
    console.error("browser print failed", error);
    return finish({ ok: false, method: "browser", error: "printFailed" });
  }
}

/** Prefer calling prepareDirectPrint() first in the same click, then this. */
export async function autoPrintSaleReceipt({ sale, t }) {
  if (!sale || typeof t !== "function") return;
  if (useSettingsStore.getState().settings?.autoPrintOnComplete === false) return;
  // No setTimeout — keeps print in the same turn after prepareDirectPrint.
  return printSaleReceipt({ sale, t, promptUsb: false });
}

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
  return printSaleReceipt({ sale: sample, t, promptUsb: true });
}

export function printInvoice() {
  console.warn("printInvoice() is deprecated. Use printSaleReceipt({ sale, t }).");
}
