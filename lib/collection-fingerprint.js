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
    .map((s) => {
      const returns = Array.isArray(s.returns)
        ? s.returns
        : s.returns && typeof s.returns === "object"
          ? Object.values(s.returns)
          : [];
      const returnItemQty = returns.reduce((sum, entry) => {
        const items = Array.isArray(entry?.items)
          ? entry.items
          : entry?.items && typeof entry.items === "object"
            ? Object.values(entry.items)
            : [];
        return sum + items.reduce((qty, item) => qty + (Number(item?.quantity) || 0), 0);
      }, 0);
      const returnedQty = (s.items || []).reduce((n, i) => n + (Number(i.returnedQty) || 0), 0);
      return `${s.id}:${s.status || ""}:${s.updatedAt || s.createdAt || ""}:${returns.length}:${returnItemQty}:${returnedQty}`;
    })
    .join(";");
}

export function categoriesFingerprint(rows) {
  if (!Array.isArray(rows) || !rows.length) return "0";
  return rows.map((c) => `${c.id}:${c.name || ""}:${c.color || ""}`).join(";");
}
