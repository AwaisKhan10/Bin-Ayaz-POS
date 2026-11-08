import { uniqueId } from "@/lib/utils";
import { useAuthStore } from "@/store/auth.store";
import { useCartStore } from "@/store/cart.store";
import { useDataStore } from "@/store/data.store";
import { stockStatus } from "@/mock/products";
import { COLLECTIONS, deleteCloudDoc, upsertCloudDoc } from "@/lib/firebase/cloud";
import {
  articleBaseOf,
  buildFamilyProducts,
  familyMatrixFromMembers,
  familyMembers,
} from "@/lib/article-family";
import { normalizeBarcode } from "@/lib/barcode";

function pushProduct(product) {
  useDataStore.getState().upsertProduct(product);
  void upsertCloudDoc(COLLECTIONS.products, product.id, product).catch((error) =>
    console.error("product sync", error)
  );
  return product;
}

function shapeFlatProduct(payload) {
  const articleNumber = String(payload.articleNumber || "").trim();
  const color = String(payload.color || "").split(",")[0].trim();
  const size = String(payload.size || "").split(",")[0].trim();
  const articleBase = String(payload.articleBase || articleBaseOf(payload) || "").trim();
  const barcode = String(payload.barcode || articleNumber || "").trim();
  const variant = {
    color,
    size,
    colorCode: payload.colorCode || "",
    sku: articleNumber || barcode,
    barcode,
    stock: Math.max(0, Number(payload.stock) || 0),
  };
  return {
    ...payload,
    articleBase: articleBase || articleNumber,
    articleNumber,
    barcode,
    color,
    size,
    colors: color ? [color] : [],
    sizes: size ? [size] : [],
    variants: color && size ? [variant] : [],
    stock: variant.stock,
  };
}

export const productService = {
  list({ query = "", categoryId = "all", status = "all" } = {}) {
    let items = useDataStore.getState().products;
    if (categoryId !== "all") items = items.filter((p) => p.categoryId === categoryId);
    if (status !== "all") items = items.filter((p) => p.status === status);
    if (query) {
      const q = query.toLowerCase();
      items = items.filter((p) =>
        [
          p.name,
          p.articleNumber,
          p.articleBase,
          p.barcode,
          p.color,
          p.size,
          p.brand,
          ...(p.colors ?? []),
          ...(p.sizes ?? []),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q)
      );
    }
    return items;
  },

  get(id) {
    return useDataStore.getState().products.find((p) => p.id === id) ?? null;
  },

  findByArticle(query) {
    return useDataStore.getState().getProductByArticle(query);
  },

  listFamily(base) {
    return familyMembers(useDataStore.getState().products, base);
  },

  familyFormState(baseOrProduct) {
    const products = useDataStore.getState().products;
    const members = familyMembers(products, baseOrProduct);
    if (!members.length) return null;
    const base = articleBaseOf(typeof baseOrProduct === "string" ? { articleNumber: baseOrProduct } : members[0]);
    return { base, members, ...familyMatrixFromMembers(members, base) };
  },

  /** Prefer exact product / variant barcode match. */
  findByScan(query) {
    return useDataStore.getState().findScanMatch(query);
  },

  search(query) {
    return useDataStore.getState().searchProducts(query);
  },

  categories() {
    return useDataStore.getState().categories;
  },

  createCategory(name) {
    const label = String(name || "").trim();
    if (!label) return null;
    const existing = useDataStore.getState().categories.find(
      (c) => String(c.name || "").toLowerCase() === label.toLowerCase()
    );
    if (existing) return existing;
    const category = {
      id: uniqueId("cat"),
      name: label,
      nameUr: label,
      color: "#C4A035",
    };
    const next = [...useDataStore.getState().categories, category];
    useDataStore.getState().setCategories(next);
    void upsertCloudDoc(COLLECTIONS.categories, category.id, category).catch((error) =>
      console.error("category sync", error)
    );
    return category;
  },

  /**
   * Save article family: every colour×size becomes its own product row
   * (unique barcode / articleNumber), like the old catalogue.
   */
  saveFamily(payload, { editingId = null } = {}) {
    const products = useDataStore.getState().products;
    const base = String(payload.articleNumber || "").trim().toUpperCase().replace(/\s+/g, "");
    if (!base) return [];

    let previous = familyMembers(products, base);
    if (editingId) {
      const current = this.get(editingId);
      if (current) {
        const fromEdit = familyMembers(products, current);
        const map = new Map(previous.map((p) => [p.id, p]));
        for (const item of fromEdit) map.set(item.id, item);
        previous = [...map.values()];
      }
    }

    const rows = buildFamilyProducts(
      {
        ...payload,
        articleNumber: base,
        colors: payload.colors,
        sizes: payload.sizes,
      },
      previous
    );

    const keepIds = new Set();
    const saved = [];
    const now = new Date().toISOString();
    const user = useAuthStore.getState().user;

    for (const row of rows) {
      const id = row.id || uniqueId("prd");
      keepIds.add(id);
      const product = shapeFlatProduct({
        ...row,
        id,
        updatedAt: now,
      });
      pushProduct(product);
      saved.push(product);
    }

    // Remove colour×size rows that were dropped from the form (and legacy multi parents).
    for (const member of previous) {
      if (keepIds.has(member.id)) continue;
      const isLegacyParent = Array.isArray(member.variants) && member.variants.length > 1;
      const sameBase = normalizeBarcode(articleBaseOf(member)) === normalizeBarcode(base);
      if (!sameBase && !isLegacyParent) continue;
      useDataStore.getState().removeProduct(member.id);
      void deleteCloudDoc(COLLECTIONS.products, member.id).catch((error) =>
        console.error("product family cleanup", error)
      );
    }

    useDataStore.getState().logActivity({
      userId: user?.id,
      action: editingId ? "product_edited" : "product_created",
      description: `Saved article ${base} as ${saved.length} barcode product(s).`,
    });

    return saved;
  },

  create(payload) {
    // Back-compat: single colour/size still works; multi → family save.
    const colors = Array.isArray(payload.colors) ? payload.colors : [];
    const sizes = Array.isArray(payload.sizes) ? payload.sizes : [];
    if (colors.length * sizes.length > 1 || colors.length > 1 || sizes.length > 1) {
      const saved = this.saveFamily(payload);
      return saved[0] || null;
    }
    if (colors.length === 1 && sizes.length === 1) {
      const saved = this.saveFamily(payload);
      return saved[0] || null;
    }
    const shaped = shapeFlatProduct(payload);
    const product = {
      ...shaped,
      id: uniqueId("prd"),
      image: shaped.image ?? null,
      updatedAt: new Date().toISOString(),
    };
    pushProduct(product);
    return product;
  },

  update(id, payload) {
    const current = this.get(id);
    if (!current) return null;
    const colors = Array.isArray(payload.colors)
      ? payload.colors
      : Array.isArray(current.colors)
        ? current.colors
        : [];
    const sizes = Array.isArray(payload.sizes)
      ? payload.sizes
      : Array.isArray(current.sizes)
        ? current.sizes
        : [];
    // Family edit from product form.
    if ((colors.length && sizes.length) || payload.articleNumber) {
      const base = String(payload.articleNumber || current.articleBase || articleBaseOf(current))
        .trim()
        .toUpperCase()
        .replace(/\s+/g, "");
      // If payload still has multi colours as comma string only, keep flat update path for stock tweaks.
      if (colors.length >= 1 && sizes.length >= 1 && (payload.colors || payload.sizes || payload.name)) {
        const saved = this.saveFamily(
          {
            ...current,
            ...payload,
            articleNumber: base.includes("-") ? articleBaseOf({ articleNumber: base, articleBase: current.articleBase }) : base,
            colors,
            sizes,
          },
          { editingId: id }
        );
        return saved.find((p) => p.id === id) || saved[0] || null;
      }
    }

    const shaped = shapeFlatProduct({ ...current, ...payload, id });
    const next = { ...current, ...shaped, id, updatedAt: new Date().toISOString() };
    pushProduct(next);
    return next;
  },

  async remove(id) {
    const current = this.get(id);
    if (!current) return { ok: false, error: "notFound" };
    useDataStore.getState().removeProduct(id);
    const cart = useCartStore.getState();
    (cart.items || [])
      .filter((item) => item.productId === id)
      .forEach((item) => cart.removeItem(item.id));
    const user = useAuthStore.getState().user;
    useDataStore.getState().logActivity({
      userId: user?.id,
      action: "product_deleted",
      description: `Deleted product ${current.name} (${current.articleNumber}).`,
    });
    try {
      await deleteCloudDoc(COLLECTIONS.products, id);
      return { ok: true };
    } catch (error) {
      console.error("product delete", error);
      return { ok: false, error: "network" };
    }
  },

  withStatus(product) {
    return { ...product, stockStatus: stockStatus(product) };
  },

  variants(product) {
    if (!product) return [];
    return this.listFamily(product);
  },
};
