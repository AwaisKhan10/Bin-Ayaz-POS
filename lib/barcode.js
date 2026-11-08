/** Normalize scanned / typed barcodes for reliable matching. */
export function normalizeBarcode(value) {
  return String(value || "")
    .replace(/[\s\-_./]/g, "")
    .trim()
    .toLowerCase();
}

/** Value encoded into the printed CODE128 bars (keep hyphens for SKU codes). */
export function barcodePrintValue(value) {
  return String(value || "")
    .replace(/\s+/g, "")
    .trim()
    .toUpperCase();
}

function ean13CheckDigit(body12) {
  const digits = body12.split("").map((d) => Number(d));
  const sum = digits.reduce((acc, n, i) => acc + n * (i % 2 === 0 ? 1 : 3), 0);
  return String((10 - (sum % 10)) % 10);
}

/**
 * Stable scannable code for a colour×size row.
 * Uses the SKU itself (CODE128) so print ↔ scan never drift, and no leading-zero EAN issues.
 */
export function variantBarcodeFromSku(sku) {
  return barcodePrintValue(sku);
}

/** Legacy numeric helper — prefer variantBarcodeFromSku for variants. */
export function generateProductBarcode(seed = "") {
  const skuStyle = variantBarcodeFromSku(seed);
  if (skuStyle && /[A-Z]/i.test(skuStyle)) return skuStyle;

  const onlyDigits = String(seed || "").replace(/\D/g, "");
  if (onlyDigits.length >= 12) {
    let body = onlyDigits.slice(0, 12);
    if (body.startsWith("0")) body = `2${body.slice(1)}`;
    return body + ean13CheckDigit(body);
  }
  const stamp = `${Date.now()}`.slice(-8);
  const rand = String(Math.floor(Math.random() * 1000)).padStart(3, "0");
  let body = `${onlyDigits}${stamp}${rand}`.replace(/\D/g, "").slice(-12).padStart(12, "2");
  if (body.startsWith("0")) body = `2${body.slice(1)}`;
  body = body.slice(0, 12);
  return body + ean13CheckDigit(body);
}

export function productScanCode(product) {
  return barcodePrintValue(product?.barcode) || barcodePrintValue(product?.articleNumber);
}

/** Expand a code into all forms a scanner / typed input might produce. */
export function barcodeCandidates(value) {
  const raw = normalizeBarcode(value);
  if (!raw) return [];
  const out = new Set([raw]);

  // Leading zeros: scanners often drop them on numeric codes.
  if (/^\d+$/.test(raw)) {
    out.add(raw.replace(/^0+/, "") || "0");
    if (raw.length < 13) out.add(raw.padStart(13, "0"));
    if (raw.length < 12) out.add(raw.padStart(12, "0"));
    if (raw.length === 13 || raw.length === 12) out.add(raw.slice(0, 12));
    if (raw.length === 13) out.add(raw.replace(/^0+/, "") || "0");
  }

  if (/^02\d{11}$/.test(raw)) {
    const plu = raw.slice(2, 7);
    out.add(plu);
    out.add(plu.replace(/^0+/, "") || "0");
  }
  if (raw.length === 8) out.add(raw.slice(0, 7));

  return [...out].filter(Boolean);
}

export function barcodesMatch(stored, scanned) {
  const left = barcodeCandidates(stored);
  const right = barcodeCandidates(scanned);
  if (!left.length || !right.length) return false;
  return left.some((a) => right.includes(a));
}
