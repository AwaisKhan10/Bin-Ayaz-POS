import { BRAND } from "@/config/brand";
import { useSettingsStore } from "@/store/settings.store";
import { buildThermalReceiptDocument } from "@/lib/thermal-receipt-html";
import { printHtmlDocument } from "@/lib/print-document";
import { receiptLabels } from "@/lib/download-receipt";

function printNode(elementId, style) {
  const node = document.getElementById(elementId);
  if (!node) {
    window.print();
    return;
  }

  const clone = node.cloneNode(true);
  clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
  clone.querySelectorAll("img").forEach((img) => {
    const src = img.getAttribute("src");
    if (src && !/^(data:|blob:|https?:)/i.test(src)) {
      try {
        img.setAttribute("src", new URL(src, window.location.origin).href);
      } catch {
        /* ignore */
      }
    }
  });

  const thermal = style === "thermal" || node.getAttribute("data-receipt") === "thermal";
  const styles = thermal
    ? `@page{size:80mm auto;margin:0}html,body{margin:0;padding:0;width:80mm;background:#fff;color:#000}
       body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
       [data-receipt="thermal"],.thermal-print-root{width:72mm!important;max-width:72mm!important;margin:0 auto!important;padding:2mm!important}
       img{max-width:100%!important;height:auto!important;filter:none!important}`
    : `@page{size:A4 portrait;margin:10mm}html,body{margin:0;padding:0;background:#fff}
       body{-webkit-print-color-adjust:exact;print-color-adjust:exact}`;

  printHtmlDocument(
    `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${thermal ? "Thermal receipt" : "Invoice"} — ${BRAND.shortName}</title><style>${styles}</style></head><body>${clone.outerHTML}</body></html>`
  );
}

/** Preferred: pass sale + t so thermal slip is built as clean 80mm HTML. */
export function printSaleReceipt({ sale, style = "thermal", t, elementId = "invoice-print" }) {
  if (typeof document === "undefined") return;

  if (style === "thermal" && sale && typeof t === "function") {
    const settings = useSettingsStore.getState().settings;
    const labels = {
      ...receiptLabels(t, sale.paymentMethod),
      originalPrice: t("sales.originalPrice"),
      sellingPrice: t("sales.sellingPrice"),
      returned: t("sales.returned"),
      refund: t("sales.refund"),
    };
    printHtmlDocument(buildThermalReceiptDocument(sale, settings, labels));
    return;
  }

  printNode(elementId, style);
}

/** Back-compat helper. Prefer printSaleReceipt({ sale, style, t }). */
export function printInvoice(style = "a4", elementId = "invoice-print") {
  printNode(elementId, style);
}
