/** Normalize scanned / typed barcodes for reliable matching. */
export function normalizeBarcode(value) {
  return String(value || "")
    .replace(/[\s\-_]/g, "")
    .trim()
    .toLowerCase();
}

/**
 * Build lookup candidates from a scanned code.
 * Handles spaces under the barcode (e.g. "0210045 000013") and common EAN-13 PLU forms.
 */
export function barcodeCandidates(value) {
  const raw = normalizeBarcode(value);
  if (!raw) return [];
  const out = [raw];

  // Human-readable often shows a gap: keep digits-only already handled by normalize.
  // EAN-13 with retail prefix 02 (variable measure / scale labels).
  if (/^02\d{11}$/.test(raw)) {
    const plu = raw.slice(2, 7); // 5-digit item/PLU
    out.push(plu);
    out.push(plu.replace(/^0+/, "") || "0");
  }

  // Try without check digit.
  if (raw.length === 13 || raw.length === 12) out.push(raw.slice(0, 12));
  if (raw.length === 8) out.push(raw.slice(0, 7));

  return [...new Set(out.filter(Boolean))];
}

export function barcodesMatch(stored, scanned) {
  const left = barcodeCandidates(stored);
  const right = barcodeCandidates(scanned);
  if (!left.length || !right.length) return false;
  return left.some((a) => right.includes(a));
}
