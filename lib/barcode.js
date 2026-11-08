/** Normalize scanned / typed barcodes for reliable matching. */
export function normalizeBarcode(value) {
  return String(value || "")
    .replace(/[\s\-_./]/g, "")
    .trim()
    .toLowerCase();
}

/** Value encoded into the printed bars. Prefer digits for hardware scanners. */
export function barcodePrintValue(value) {
  const raw = String(value || "").replace(/\s+/g, "").trim();
  if (/^\d+$/.test(raw)) return raw;
  return raw.toUpperCase();
}

function ean13CheckDigit(body12) {
  const digits = body12.split("").map((d) => Number(d));
  const sum = digits.reduce((acc, n, i) => acc + n * (i % 2 === 0 ? 1 : 3), 0);
  return String((10 - (sum % 10)) % 10);
}

function hash32(text) {
  let h = 2166136261;
  const s = String(text || "");
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Stable numeric EAN-13 barcode from a SKU seed.
 * Always starts with 2–9 (never leading zero — scanners drop those).
 * Same SKU → same barcode every time.
 */
export function generateProductBarcode(seed = "") {
  const key = String(seed || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
  const a = String(hash32(key || "BINAYAZ")).padStart(10, "0");
  const b = String(hash32(`${key}#BA`)).padStart(10, "0");
  // In-store prefix 2 + 11 digits from hashes
  let body = `2${a.slice(-6)}${b.slice(-5)}`.replace(/\D/g, "").slice(0, 12);
  while (body.length < 12) body += "7";
  if (body.startsWith("0")) body = `2${body.slice(1)}`;
  body = body.slice(0, 12);
  return body + ean13CheckDigit(body);
}

/** @deprecated alias — numeric barcode from SKU */
export function variantBarcodeFromSku(sku) {
  return generateProductBarcode(sku);
}

export function isNumericBarcode(value) {
  return /^\d{8,14}$/.test(String(value || "").trim());
}

export function productScanCode(product) {
  const barcode = String(product?.barcode || "").trim();
  if (isNumericBarcode(barcode)) return barcode;
  if (barcode) return barcodePrintValue(barcode);
  return barcodePrintValue(product?.articleNumber);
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
