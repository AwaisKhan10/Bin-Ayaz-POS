import { BRAND } from "@/config/brand";
import { formatDate, formatTime } from "@/lib/format";
import { formatMoney } from "@/lib/currency";
import { changeDue } from "@/lib/calculations";
import { itemSellingAmount, saleRefundedTotal } from "@/lib/sales";
import { RECEIPT_POLICY_UR } from "@/lib/receipt-policy";

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

function encoder() {
  if (typeof TextEncoder !== "undefined") return new TextEncoder();
  return {
    encode(text) {
      const out = [];
      for (let i = 0; i < text.length; i += 1) out.push(text.charCodeAt(i) & 0xff);
      return new Uint8Array(out);
    },
  };
}

function concatChunks(chunks) {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function bytes(...values) {
  return new Uint8Array(values);
}

function textBytes(value) {
  return encoder().encode(String(value ?? ""));
}

function line(value = "") {
  return concatChunks([textBytes(value), bytes(LF)]);
}

function padRow(left, right, width) {
  const l = String(left ?? "");
  const r = String(right ?? "");
  const space = Math.max(1, width - l.length - r.length);
  return `${l}${" ".repeat(space)}${r}`.slice(0, width);
}

function wrap(value, width) {
  const text = String(value ?? "");
  if (text.length <= width) return [text];
  const rows = [];
  for (let i = 0; i < text.length; i += width) rows.push(text.slice(i, i + width));
  return rows;
}

/**
 * Build raw ESC/POS bytes for an 80mm thermal printer.
 * Alignment comes from settings (margin + chars per line).
 */
export function buildEscPosReceipt(sale, settings, labels) {
  const width = Math.min(48, Math.max(24, Number(settings.receiptCharsPerLine) || 42));
  const margin = Math.min(12, Math.max(0, Number(settings.receiptLeftMargin) || 0));
  const feed = Math.min(8, Math.max(1, Number(settings.receiptFeedLines) || 3));
  const indent = " ".repeat(margin);
  const usable = Math.max(16, width - margin);
  const currency = settings.currency || "PKR";
  const change = changeDue(sale.grandTotal, sale.cashReceived);
  const salesmanCode = sale.salesman?.code || sale.salesmanCode;
  const salesman = `${sale.salesman?.name ?? "-"}${salesmanCode ? ` (${salesmanCode})` : ""}`;

  const chunks = [];
  const push = (chunk) => chunks.push(chunk);
  const write = (value) => {
    for (const row of wrap(`${indent}${value}`, width)) push(line(row));
  };
  const rule = () => write("-".repeat(usable));

  // Init + code page
  push(bytes(ESC, 0x40));
  push(bytes(ESC, 0x74, 0x00));

  // Center header
  push(bytes(ESC, 0x61, 1));
  push(bytes(ESC, 0x45, 1)); // bold
  write(settings.companyName || BRAND.name);
  push(bytes(ESC, 0x45, 0));
  write(BRAND.address || "");
  if (BRAND.phone) write(BRAND.phone);
  for (const contact of BRAND.contacts || []) {
    write(`${contact.name}  ${contact.phone}`);
  }
  push(bytes(ESC, 0x61, 0));
  rule();

  write(`${labels.number}: ${sale.invoiceNumber}`);
  // CODE128 invoice barcode for return scan (GS k 73)
  const invoiceCode = String(sale.invoiceNumber || "").trim();
  if (invoiceCode) {
    push(bytes(ESC, 0x61, 1));
    const payload = encoder().encode(invoiceCode);
    push(bytes(GS, 0x68, 60)); // barcode height
    push(bytes(GS, 0x77, 2)); // module width
    push(bytes(GS, 0x48, 2)); // HRI below
    push(bytes(GS, 0x6b, 73, payload.length + 2, 0x7b, 0x42, ...payload));
    push(bytes(LF));
    push(bytes(ESC, 0x61, 0));
  }
  write(`${labels.date}: ${formatDate(sale.createdAt)} ${formatTime(sale.createdAt)}`);
  write(`${labels.billedBy}: ${sale.cashier?.name ?? "-"}`);
  write(`${labels.servedBy}: ${salesman}`);
  rule();

  for (const item of sale.items || []) {
    for (const row of wrap(item.name, usable)) write(row);
    const meta = [item.articleNumber, item.color, item.size].filter(Boolean).join(" / ");
    if (meta) write(meta);
    write(
      padRow(
        `${item.quantity} x ${formatMoney(item.unitPrice, currency)}`,
        formatMoney(itemSellingAmount(item), currency),
        usable
      )
    );
  }

  rule();
  write(padRow(labels.subtotal, formatMoney(sale.itemsSubtotal, currency), usable));
  write(padRow(labels.discount, formatMoney(sale.totalDiscount, currency), usable));
  push(bytes(ESC, 0x45, 1));
  write(padRow(labels.grandTotal, formatMoney(sale.grandTotal, currency), usable));
  push(bytes(ESC, 0x45, 0));
  if (saleRefundedTotal(sale) > 0) {
    write(padRow(labels.refund, formatMoney(saleRefundedTotal(sale), currency), usable));
  }
  write(`${labels.payment}: ${labels.paymentMethod || sale.paymentMethod}`);
  if (sale.paymentMethod === "cash") {
    write(padRow(labels.cashReceived, formatMoney(sale.cashReceived, currency), usable));
    write(padRow(labels.change, formatMoney(change, currency), usable));
  }
  rule();

  // Policy (best-effort; some printers skip non-Latin)
  push(bytes(ESC, 0x61, 2)); // right for Urdu feel
  for (const policy of RECEIPT_POLICY_UR) write(`* ${policy}`);
  push(bytes(ESC, 0x61, 0));

  for (let i = 0; i < feed; i += 1) push(bytes(LF));
  // Partial cut
  push(bytes(GS, 0x56, 0x00));

  return concatChunks(chunks);
}
