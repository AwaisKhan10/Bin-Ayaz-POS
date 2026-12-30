import { useSettingsStore } from "@/store/settings.store";
import { buildThermalReceiptDocument } from "@/lib/thermal-receipt-html";
import { printReceiptDocument } from "@/lib/print-document";
import { receiptLabels } from "@/lib/download-receipt";
import { buildEscPosReceipt } from "@/lib/escpos-receipt";
import {
  isDirectUsbPrintReady,
  printBytesToUsbPrinter,
  readSavedUsbPrinter,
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
 * One-click print.
 * Shop settings may still say USB — try a linked USB printer first, then always
 * fall back to the browser receipt so Complete Sale cannot stall with no slip.
 */
export async function printSaleReceipt({ sale, t } = {}) {
  if (typeof document === "undefined" || !sale || typeof t !== "function") return;
  const settings = useSettingsStore.getState().settings || {};
  const labels = buildLabels(t, sale.paymentMethod);

  // Only try USB when this browser already linked a printer. Otherwise go
  // straight to the receipt window so Complete Sale still prints.
  if (settings.printMethod !== "browser" && readSavedUsbPrinter()) {
    try {
      if (await isDirectUsbPrintReady()) {
        await printBytesToUsbPrinter(buildEscPosReceipt(sale, settings, labels));
        return;
      }
    } catch (error) {
      console.warn("usb print failed, using browser receipt", error);
    }
  }

  try {
    printViaBrowser({ sale, t });
  } catch (error) {
    console.error("printSaleReceipt", error);
  }
}

/** Back-compat — always thermal when sale+t provided via printSaleReceipt. */
export function printInvoice() {
  // Prefer printSaleReceipt({ sale, t }). Kept so old imports do not crash.
  console.warn("printInvoice() is deprecated. Use printSaleReceipt({ sale, t }).");
}
