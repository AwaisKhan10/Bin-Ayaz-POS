import { barcodesMatch, normalizeBarcode, variantBarcodeFromSku } from "@/lib/barcode";
import { uniqueLabels, variantKey } from "@/lib/variants";

/** Stable color codes — same colour → same code across the shop. */
export const COLOR_CODE_PRESETS = {
  Black: "01",
  White: "02",
  Navy: "03",
  Charcoal: "04",
  Brown: "05",
  Olive: "06",
  Grey: "07",
  Gray: "07",
  Beige: "08",
  Maroon: "09",
  Burgundy: "10",
  Camel: "11",
  Ivory: "12",
  "Dark Brown": "13",
  Mustard: "14",
  Cream: "15",
  Green: "16",
  Blue: "17",
  Coffee: "18",
  Coffe: "18",
  Pink: "19",
  Yellow: "20",
  Red: "21",
  "Mix Shade": "22",
};

function clean(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

export function sizeCodeFor(size) {
  return clean(size)
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/[^A-Z0-9]/g, "");
}

export function colorCodeFor(color, usedCodes = []) {
  const label = clean(color);
  if (!label) return "00";
  const preset = COLOR_CODE_PRESETS[label] || COLOR_CODE_PRESETS[label.replace(/\b\w/g, (c) => c.toUpperCase())];
  if (preset) return preset;

  const used = new Set((usedCodes || []).map((c) => String(c).padStart(2, "0")));
  // Deterministic-ish from name, then find free 2-digit slot.
  let hash = 0;
  for (let i = 0; i < label.length; i += 1) hash = (hash * 31 + label.charCodeAt(i)) % 90;
  let code = String(23 + (hash % 70)).padStart(2, "0");
  let guard = 0;
  while (used.has(code) && guard < 90) {
    code = String((Number(code) % 99) + 1).padStart(2, "0");
    guard += 1;
  }
  return code;
}

export function buildVariantSku(articleNumber, colorCode, size) {
  const article = clean(articleNumber).toUpperCase().replace(/\s+/g, "");
  const code = String(colorCode || "00").padStart(2, "0");
  const sizePart = sizeCodeFor(size) || "OS";
  if (!article) return `${code}-${sizePart}`;
  return `${article}-${code}-${sizePart}`;
}

export function colorCodeMap(colors, previousRows = []) {
  const map = new Map();
  const used = [];
  for (const row of previousRows) {
    const key = clean(row.color).toLowerCase();
    if (key && row.colorCode) {
      map.set(key, String(row.colorCode).padStart(2, "0"));
      used.push(row.colorCode);
    }
  }
  for (const color of uniqueLabels(colors)) {
    const key = clean(color).toLowerCase();
    if (map.has(key)) continue;
    const next = colorCodeFor(color, used);
    map.set(key, next);
    used.push(next);
  }
  return map;
}

function isLegacyNumericBarcode(barcode, sku) {
  const code = String(barcode || "").trim();
  if (!code) return true;
  // Old EAN-style codes (digits only, often with leading zeros) do not survive scan reliably.
  if (/^\d+$/.test(code)) return true;
  // Prefer SKU barcode when stored code is unrelated noise.
  if (sku && normalizeBarcode(code) === normalizeBarcode(sku)) return false;
  return false;
}

/**
 * Build / refresh color×size rows with stable sku + unique barcode (= SKU).
 * Keeps stock. Migrates legacy numeric barcodes onto the SKU so print ↔ scan match.
 */
export function enrichVariantMatrix(articleNumber, colors, sizes, previous = [], { forceSkuBarcode = false } = {}) {
  const prevMap = new Map(
    (previous || []).map((row) => [variantKey(row.color, row.size), row])
  );
  const codes = colorCodeMap(colors, previous);
  const usedBarcodes = new Set();

  return uniqueLabels(colors).flatMap((color) => {
    const colorCode = codes.get(clean(color).toLowerCase()) || colorCodeFor(color);
    return uniqueLabels(sizes).map((size) => {
      const prev = prevMap.get(variantKey(color, size));
      const sku = buildVariantSku(articleNumber, colorCode, size);
      const skuBarcode = variantBarcodeFromSku(sku);
      let barcode = String(prev?.barcode || "").trim();
      if (
        forceSkuBarcode ||
        !barcode ||
        isLegacyNumericBarcode(barcode, sku) ||
        usedBarcodes.has(normalizeBarcode(barcode))
      ) {
        barcode = skuBarcode;
      }
      // Last-resort uniqueness within this product.
      let n = 0;
      while (usedBarcodes.has(normalizeBarcode(barcode)) && n < 20) {
        barcode = variantBarcodeFromSku(`${sku}-${n + 1}`);
        n += 1;
      }
      usedBarcodes.add(normalizeBarcode(barcode));
      return {
        color: clean(color),
        size: clean(size),
        colorCode,
        sku,
        barcode,
        stock: Math.max(0, Number(prev?.stock) || 0),
      };
    });
  });
}

export function findVariantInProduct(product, query) {
  if (!query || !product) return null;
  const rows = Array.isArray(product.variants) ? product.variants : [];
  for (const row of rows) {
    if (barcodesMatch(row.barcode, query) || barcodesMatch(row.sku, query)) return row;
  }
  return null;
}

export function findProductVariantByScan(products, query) {
  const needle = normalizeBarcode(query);
  if (!needle) return null;
  for (const product of products || []) {
    const variant = findVariantInProduct(product, query);
    if (variant) {
      return {
        product,
        variant,
        color: variant.color,
        size: variant.size,
        barcode: variant.barcode,
        sku: variant.sku,
      };
    }
  }
  return null;
}
