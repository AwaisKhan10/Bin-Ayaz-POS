/** Cheap fingerprint so cloud snapshots can skip no-op store rewrites. */

function variantStockSig(product) {
  const rows = Array.isArray(product?.variants) ? product.variants : [];
  if (!rows.length) return String(product?.stock ?? 0);
  return rows.map((row) => `${row.color}|${row.size}:${row.stock ?? 0}`).join(",");
}

export function productsFingerprint(rows) {
  if (!Array.isArray(rows) || !rows.length) return "0";
  return rows
    .map(
      (p) =>
        `${p.id}:${p.updatedAt || ""}:${p.barcode || ""}:${variantStockSig(p)}:${p.salePrice ?? ""}`
    )
    .join(";");
}

export function salesFingerprint(rows) {
  if (!Array.isArray(rows) || !rows.length) return "0";
  return rows
    .map(
      (s) =>
        `${s.id}:${s.status || ""}:${s.updatedAt || s.createdAt || ""}:${Array.isArray(s.returns) ? s.returns.length : 0}:${(s.items || []).reduce((n, i) => n + (Number(i.returnedQty) || 0), 0)}`
    )
    .join(";");
}

export function categoriesFingerprint(rows) {
  if (!Array.isArray(rows) || !rows.length) return "0";
  return rows.map((c) => `${c.id}:${c.name || ""}:${c.color || ""}`).join(";");
}
