import { useSettingsStore } from "@/store/settings.store";
import { buildThermalReceiptDocument } from "@/lib/thermal-receipt-html";
import { printReceiptDocument } from "@/lib/print-document";
import { receiptLabels } from "@/lib/download-receipt";

function receiptStyle() {
  const style = useSettingsStore.getState().settings?.defaultReceiptStyle;
  return style === "a4" ? "a4" : "thermal";
}

/** One-click print — uses Settings → receipt printer (thermal or POS/A4). */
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

/** Back-compat — always thermal when sale+t provided via printSaleReceipt. */
export function printInvoice() {
  // Prefer printSaleReceipt({ sale, t }). Kept so old imports do not crash.
  console.warn("printInvoice() is deprecated. Use printSaleReceipt({ sale, t }).");
}


// print solved
