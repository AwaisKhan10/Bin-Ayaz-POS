import { useSettingsStore } from "@/store/settings.store";
import { buildThermalReceiptDocument } from "@/lib/thermal-receipt-html";
import { printReceiptDocument } from "@/lib/print-document";
import { receiptLabels } from "@/lib/download-receipt";

function receiptStyle() {
  const style = useSettingsStore.getState().settings?.defaultReceiptStyle;
  return style === "a4" ? "a4" : "thermal";
}

/** One-click / auto print — uses Settings → receipt printer (thermal or POS/A4). */
export function printSaleReceipt({ sale, t }) {
  if (typeof document === "undefined" || !sale || typeof t !== "function") return;
  const settings = useSettingsStore.getState().settings;
  const style = receiptStyle();
  const labels = {
    ...receiptLabels(t, sale.paymentMethod),
    originalPrice: t("sales.originalPrice"),
    sellingPrice: t("sales.sellingPrice"),
    returned: t("sales.returned"),
    refund: t("sales.refund"),
  };
  printReceiptDocument(buildThermalReceiptDocument(sale, settings, labels, style), { style });
}

/** Fire print after checkout without waiting for the invoice modal. */
export function autoPrintSaleReceipt({ sale, t }) {
  if (!sale || typeof t !== "function") return;
  const enabled = useSettingsStore.getState().settings?.autoPrintOnComplete !== false;
  if (!enabled) return;
  // Next tick so React can paint, then print (works with --kiosk-printing = silent).
  window.setTimeout(() => printSaleReceipt({ sale, t }), 120);
}

/** Back-compat — always thermal when sale+t provided via printSaleReceipt. */
export function printInvoice() {
  // Prefer printSaleReceipt({ sale, t }). Kept so old imports do not crash.
  console.warn("printInvoice() is deprecated. Use printSaleReceipt({ sale, t }).");
}
