/** Normalize scanned / typed barcodes for reliable matching. */
export function normalizeBarcode(value) {
  return String(value || "")
    .replace(/[\s\-_./]/g, "")
    .trim()
    .toLowerCase();
}

/** Value encoded into printed bars — keep digits/text as stored (only strip spaces). */
export function barcodePrintValue(value) {
  return String(value || "")
    .replace(/\s+/g, "")
    .trim();
}

function ean13CheckDigit(body12) {
  const digits = body12.split("").map((d) => Number(d));
  const sum = digits.reduce((acc, n, i) => acc + n * (i % 2 === 0 ? 1 : 3), 0);
  return String((10 - (sum % 10)) % 10);
}

/**
 * Auto-generate a NEW barcode only when creating a product with an empty code.
 * Never use this to overwrite an existing stored barcode.
 */
export function generateProductBarcode(seed = "") {
  const digits = String(seed || "").replace(/\D/g, "");
  if (digits.length >= 12) {
    let body = digits.slice(0, 12);
    if (body.startsWith("0")) body = `2${body.slice(1)}`;
    return body + ean13CheckDigit(body);
  }
  const stamp = `${Date.now()}`.slice(-9);
  const rand = String(Math.floor(Math.random() * 1000)).padStart(3, "0");
  let body = `${digits}${stamp}${rand}`.replace(/\D/g, "").slice(-12).padStart(12, "2");
  if (body.startsWith("0")) body = `2${body.slice(1)}`;
  body = body.slice(0, 12);
  return body + ean13CheckDigit(body);
}

export function productScanCode(product) {
  return barcodePrintValue(product?.barcode) || barcodePrintValue(product?.articleNumber);
}

/** Expand a code into forms a scanner / typed input might produce. */
export function barcodeCandidates(value) {
  const raw = normalizeBarcode(value);
  if (!raw) return [];
  const out = new Set([raw]);

  // Scanners often drop leading zeros on numeric codes.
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
