import { productService } from "@/services/product.service";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { stockStatus } from "@/mock/products";

export const inventoryService = {
  list({ query = "", categoryId = "all", status = "all" } = {}) {
    return productService
      .list({ query, categoryId, status: "all" })
      .map((p) => ({ ...p, stockStatus: stockStatus(p) }))
      .filter((p) => (status === "all" ? true : p.stockStatus === status));
  },

  adjust(id, stock, reason) {
    const current = productService.get(id);
    if (!current) return null;
    useDataStore.getState().adjustStock(id, stock);
    const user = useAuthStore.getState().user;
    useDataStore.getState().logActivity({
      userId: user?.id,
      action: "stock_changed",
      description: `Stock for ${current.name} changed from ${current.stock} to ${stock}. ${reason}`,
    });
    return productService.get(id);
  },

  valuation() {
    return useDataStore.getState().products.reduce(
      (sum, p) => sum + p.costPrice * p.stock,
      0
    );
  },

  retailValuation() {
    return useDataStore.getState().products.reduce(
      (sum, p) => sum + p.salePrice * p.stock,
      0
    );
  },
};
