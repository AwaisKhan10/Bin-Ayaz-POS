import { uniqueId } from "@/lib/utils";
import { enrichVariantMatrix, buildVariantSku, colorCodeFor } from "@/lib/variant-codes";
import { uniqueLabels, variantKey } from "@/lib/variants";
import { barcodePrintValue, generateProductBarcode, isNumericBarcode, normalizeBarcode } from "@/lib/barcode";

function clean(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

function firstLabel(value, list) {
  if (Array.isArray(list) && list[0]) return clean(list[0]);
  return clean(String(value || "").split(",")[0]);
}

/** Base article the shop types (BA12). Children use full SKU as their articleNumber. */
export function articleBaseOf(product) {
  const base = clean(product?.articleBase);
  if (base) return base.toUpperCase().replace(/\s+/g, "");
  const article = clean(product?.articleNumber).toUpperCase().replace(/\s+/g, "");
  const m = article.match(/^([A-Z0-9]+)-\d{2}-/i);
  if (m) return m[1].toUpperCase();
  return article;
}

export function familyMembers(products, baseOrProduct) {
  const base =
    typeof baseOrProduct === "string"
      ? clean(baseOrProduct).toUpperCase().replace(/\s+/g, "")
      : articleBaseOf(baseOrProduct);
  if (!base) return [];
  const needle = normalizeBarcode(base);
  return (products || []).filter((product) => {
    if (normalizeBarcode(articleBaseOf(product)) === needle) return true;
    return normalizeBarcode(product.articleNumber) === needle;
  });
}

/**
 * One flat product per colour×size — same model as old catalogue rows
 * (unique articleNumber + barcode, single colour, single size).
 */
export function buildFamilyProducts(payload, previousMembers = []) {
  const base = clean(payload.articleNumber || payload.articleBase)
    .toUpperCase()
    .replace(/\s+/g, "");
  const colors = uniqueLabels(payload.colors || []);
  const sizes = uniqueLabels(payload.sizes || []);

  const fromMembers = (previousMembers || []).flatMap((member) => {
    if (Array.isArray(member.variants) && member.variants.length) {
      return member.variants;
    }
    return [
      {
        color: firstLabel(member.color, member.colors),
        size: firstLabel(member.size, member.sizes),
        stock: Number(member.stock) || 0,
        barcode: member.barcode,
        sku: member.articleNumber || member.barcode,
        colorCode: member.colorCode || colorCodeFor(firstLabel(member.color, member.colors)),
      },
    ];
  });
  // Form cells win for stock quantities the user just typed.
  const fromForm = Array.isArray(payload.variants) ? payload.variants : [];
  const previousRows = [...fromMembers, ...fromForm];

  // Migrates letter SKUs / leading-zero codes → stable numeric EAN; keeps good digit barcodes.
  const matrix = enrichVariantMatrix(base, colors, sizes, previousRows);

  const prevByVariant = new Map();
  for (const member of previousMembers || []) {
    // Legacy parent with many variants — do not reuse parent id for children.
    if (Array.isArray(member.variants) && member.variants.length > 1) continue;
    const color = firstLabel(member.color, member.colors);
    const size = firstLabel(member.size, member.sizes);
    if (color && size) prevByVariant.set(variantKey(color, size), member);
  }

  const colorImages = Array.isArray(payload.colorImages) ? payload.colorImages : [];

  return matrix.map((row) => {
    const prev = prevByVariant.get(variantKey(row.color, row.size)) || null;
    const photo =
      colorImages.find((item) => clean(item.color).toLowerCase() === row.color.toLowerCase())?.image ||
      prev?.image ||
      null;
    const sku = barcodePrintValue(row.sku || buildVariantSku(base, row.colorCode, row.size));
    const prevBarcode = String(prev?.barcode || "").trim();
    const barcode =
      row.barcode && isNumericBarcode(row.barcode) && !String(row.barcode).startsWith("0")
        ? String(row.barcode).trim()
        : prevBarcode && isNumericBarcode(prevBarcode) && !prevBarcode.startsWith("0")
          ? prevBarcode
          : generateProductBarcode(sku);
    return {
      name: payload.name,
      articleBase: base,
      articleNumber: sku,
      barcode,
      categoryId: payload.categoryId,
      brand: payload.brand,
      color: row.color,
      size: row.size,
      colors: [row.color],
      sizes: [row.size],
      colorCode: row.colorCode,
      costPrice: Number(payload.costPrice) || 0,
      salePrice: Number(payload.salePrice) || 0,
      stock: Math.max(0, Number(row.stock) || 0),
      lowStockThreshold: Number(payload.lowStockThreshold) || 0,
      description: payload.description || "",
      status: payload.status || "active",
      image: photo,
      images: photo ? [photo] : [],
      colorImages: photo ? [{ color: row.color, image: photo }] : [],
      variants: [
        {
          color: row.color,
          size: row.size,
          colorCode: row.colorCode,
          sku,
          barcode,
          stock: Math.max(0, Number(row.stock) || 0),
        },
      ],
      id: prev?.id || null,
    };
  });
}

export function familyMatrixFromMembers(members, base) {
  const list = members || [];
  // Prefer expanding a legacy multi-variant parent.
  const legacy = list.find((m) => Array.isArray(m.variants) && m.variants.length > 1);
  if (legacy) {
    const colors = uniqueLabels(legacy.colors?.length ? legacy.colors : String(legacy.color || "").split(","));
    const sizes = uniqueLabels(legacy.sizes?.length ? legacy.sizes : String(legacy.size || "").split(","));
    return {
      colors,
      sizes,
      cells: enrichVariantMatrix(base, colors, sizes, legacy.variants),
      colorImages: Array.isArray(legacy.colorImages) ? legacy.colorImages : [],
      template: legacy,
    };
  }

  const colors = uniqueLabels(list.map((m) => firstLabel(m.color, m.colors)));
  const sizes = uniqueLabels(list.map((m) => firstLabel(m.size, m.sizes)));
  const previous = list.map((m) => ({
    color: firstLabel(m.color, m.colors),
    size: firstLabel(m.size, m.sizes),
    stock: Number(m.stock) || 0,
    barcode: m.barcode,
    sku: m.articleNumber || m.barcode,
    colorCode: m.colorCode,
  }));
  return {
    colors,
    sizes,
    cells: enrichVariantMatrix(base, colors, sizes, previous),
    colorImages: list.flatMap((m) => (Array.isArray(m.colorImages) ? m.colorImages : [])),
    template: list[0] || null,
  };
}

function shapeFlatChild(payload) {
  const articleNumber = String(payload.articleNumber || "").trim();
  const color = firstLabel(payload.color, payload.colors);
  const size = firstLabel(payload.size, payload.sizes);
  const barcode = String(payload.barcode || articleNumber || "").trim();
  const articleBase = String(payload.articleBase || articleBaseOf(payload) || "").trim();
  return {
    ...payload,
    articleBase: articleBase || articleNumber,
    articleNumber,
    barcode,
    color,
    size,
    colors: color ? [color] : [],
    sizes: size ? [size] : [],
    variants:
      color && size
        ? [
            {
              color,
              size,
              colorCode: payload.colorCode || "",
              sku: articleNumber || barcode,
              barcode,
              stock: Math.max(0, Number(payload.stock) || 0),
            },
          ]
        : [],
    stock: Math.max(0, Number(payload.stock) || 0),
  };
}

/** Explode legacy multi-variant parents into flat barcode products. */
export function explodeLegacyVariantProducts(rows) {
  const out = [];
  const dirty = [];
  const deleteIds = [];
  const seenBarcode = new Set();

  for (const product of rows || []) {
    const variants = Array.isArray(product.variants) ? product.variants : [];
    if (variants.length <= 1) {
      if (variants.length === 1) {
        const row = variants[0];
        const flat = shapeFlatChild({
          ...product,
          articleBase: product.articleBase || articleBaseOf(product),
          articleNumber: row.sku || product.articleNumber,
          barcode: row.barcode || row.sku || product.barcode,
          color: row.color,
          size: row.size,
          colorCode: row.colorCode,
          stock: row.stock,
        });
        const key = normalizeBarcode(flat.barcode || flat.articleNumber);
        if (key && seenBarcode.has(key)) continue;
        if (key) seenBarcode.add(key);
        if (
          flat.articleNumber !== product.articleNumber ||
          flat.barcode !== product.barcode ||
          !product.articleBase
        ) {
          dirty.push(flat);
        }
        out.push(flat);
      } else {
        out.push(product);
      }
      continue;
    }

    const base = articleBaseOf(product) || String(product.articleNumber || "").trim();
    const children = buildFamilyProducts(
      {
        ...product,
        articleNumber: base,
        colors: product.colors?.length ? product.colors : String(product.color || "").split(","),
        sizes: product.sizes?.length ? product.sizes : String(product.size || "").split(","),
      },
      []
    );

    deleteIds.push(product.id);
    for (const child of children) {
      const key = normalizeBarcode(child.barcode || child.articleNumber);
      if (key && seenBarcode.has(key)) continue;
      if (key) seenBarcode.add(key);
      const existing = (rows || []).find(
        (p) =>
          p.id !== product.id &&
          (normalizeBarcode(p.barcode) === key || normalizeBarcode(p.articleNumber) === key)
      );
      const flat = shapeFlatChild({
        ...child,
        id: existing?.id || uniqueId("prd"),
        updatedAt: new Date().toISOString(),
      });
      dirty.push(flat);
      out.push(flat);
    }
  }

  return { products: out, dirty, deleteIds };
}
