export const PRODUCTS = [];

export function stockStatus(product) {
  if (!product || product.stock <= 0) return "out";
  if (product.stock <= (product.lowStockThreshold ?? 5)) return "low";
  return "in";
}
