import { BRAND } from "@/config/brand";
import { formatMoney } from "@/lib/currency";
import { productScanCode } from "@/lib/barcode";
import { barcodeSvgMarkup } from "@/lib/barcode-svg";
import { BARCODE_LABEL_STYLES, printHtml } from "@/lib/print-document";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function printProductBarcodes(products, { copies = 1, currency = "PKR" } = {}) {
  const list = (Array.isArray(products) ? products : [products]).filter(Boolean);
  if (!list.length) return false;

  const labels = [];
  list.forEach((product) => {
    const code = productScanCode(product);
    if (!code) return;
    const svg = barcodeSvgMarkup(code, { height: 52, width: 1.45 });
    if (!svg) return;
    const count = Math.max(1, Math.min(50, Number(copies) || 1));
    for (let i = 0; i < count; i += 1) {
      labels.push(`
        <div class="label">
          <div class="name">${escapeHtml(product.name || BRAND.shortName)}</div>
          <div class="meta">${escapeHtml(product.articleNumber || "")}${
            product.color || product.size
              ? ` · ${escapeHtml([product.color, product.size].filter(Boolean).join(" / "))}`
              : ""
          }</div>
          <div class="price">${escapeHtml(formatMoney(product.salePrice, currency))}</div>
          ${svg}
          <div class="code">${escapeHtml(code)}</div>
        </div>
      `);
    }
  });

  if (!labels.length) return false;
  printHtml({
    title: "Barcode labels",
    styles: BARCODE_LABEL_STYLES,
    bodyHtml: labels.join(""),
  });
  return true;
}
