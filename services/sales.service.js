import { uniqueId } from "@/lib/utils";
import { applyBillTotal, cartTotals } from "@/lib/calculations";
import { roundMoney } from "@/lib/currency";
import { canReturnSale, refundForQuantity, remainingQty } from "@/lib/sales";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { useSettingsStore } from "@/store/settings.store";
import { useUiStore } from "@/store/ui.store";
import { COLLECTIONS, deleteCloudDoc, upsertCloudDoc } from "@/lib/firebase/cloud";
import { canDeleteSale } from "@/lib/permissions";

function pad(n) {
  return String(n).padStart(5, "0");
}

function pushSale(sale) {
  const store = useDataStore.getState();
  const exists = store.sales.some((item) => item.id === sale.id);
  if (exists) store.updateSale(sale.id, sale);
  else store.addSale(sale);
  void upsertCloudDoc(COLLECTIONS.sales, sale.id, sale).catch((error) =>
    console.error("sale sync", error)
  );
}

function pushProducts(ids) {
  const products = useDataStore.getState().products;
  for (const id of ids) {
    const product = products.find((item) => item.id === id);
    if (!product) continue;
    void upsertCloudDoc(COLLECTIONS.products, product.id, product).catch((error) =>
      console.error("stock sync", error)
    );
  }
}

function pushSettings(patch) {
  useSettingsStore.getState().updateSettings(patch);
  const settings = useSettingsStore.getState().settings;
  void upsertCloudDoc(COLLECTIONS.settings, "app", settings).catch((error) =>
    console.error("settings sync", error)
  );
}

export const salesService = {
  list({
    query = "",
    cashierId = "all",
    salesmanId = "all",
    paymentMethod = "all",
    status = "all",
    from,
    to,
  } = {}) {
    const store = useDataStore.getState();
    let items = store.sales.map((s) => store.enrichSale(s));
    if (cashierId !== "all") items = items.filter((s) => s.cashierId === cashierId);
    if (salesmanId !== "all") items = items.filter((s) => s.salesmanId === salesmanId);
    if (paymentMethod !== "all") items = items.filter((s) => s.paymentMethod === paymentMethod);
    if (status !== "all") items = items.filter((s) => s.status === status);
    if (from) {
      const start = new Date(from).getTime();
      items = items.filter((s) => new Date(s.createdAt).getTime() >= start);
    }
    if (to) {
      const end = new Date(to).getTime();
      items = items.filter((s) => new Date(s.createdAt).getTime() <= end);
    }
    if (query) {
      const q = query.toLowerCase();
      items = items.filter((s) =>
        [
          s.invoiceNumber,
          s.cashier?.name,
          s.salesman?.name,
          s.salesmanCode,
          s.salesman?.code,
          ...(s.items ?? []).flatMap((item) => [item.name, item.articleNumber]),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q)
      );
    }
    return items;
  },

  get(id) {
    const store = useDataStore.getState();
    const sale = store.sales.find((s) => s.id === id);
    return sale ? store.enrichSale(sale) : null;
  },

  complete({ items, orderDiscount, paymentMethod, cashReceived, salesmanId, taxPercent, showOriginalPrice, billTotal }) {
    const settings = useSettingsStore.getState().settings;
    const cashier = useAuthStore.getState().user;
    const salesman = useDataStore.getState().users.find((u) => u.id === salesmanId) ?? null;
    const invoiceNumber = `${settings.invoicePrefix}-${pad(settings.nextInvoiceNumber)}`;
    const sale = {
      id: uniqueId("sale"),
      invoiceNumber,
      createdAt: new Date().toISOString(),
      cashierId: cashier?.id,
      cashierName: cashier?.name ?? "",
      salesmanId: salesmanId || null,
      salesmanName: salesman?.name ?? "",
      salesmanCode: salesman?.code ?? "",
      paymentMethod,
      status: "completed",
      taxPercent: taxPercent ?? settings.taxPercent,
      orderDiscount,
      cashReceived: paymentMethod === "cash" ? Number(cashReceived) || 0 : 0,
      showOriginalPrice: Boolean(showOriginalPrice),
      ...(billTotal !== undefined && billTotal !== null && String(billTotal).trim() !== "" && Number.isFinite(Number(billTotal))
        ? { billTotal: roundMoney(Math.max(0, Number(billTotal))) }
        : {}),
      returns: [],
      items: items.map((i) => ({
        productId: i.productId,
        name: i.name,
        articleNumber: i.articleNumber,
        color: i.color,
        size: i.size,
        originalPrice: i.originalPrice ?? i.unitPrice,
        unitPrice: i.unitPrice,
        costPrice: i.costPrice,
        quantity: i.quantity,
        discount: i.discount,
        image: i.image || "",
        returnedQty: 0,
      })),
    };
    useDataStore.getState().reduceStockForSale(sale.items);
    pushSale(sale);
    pushProducts([...new Set(sale.items.map((item) => item.productId).filter(Boolean))]);
    pushSettings({
      nextInvoiceNumber: settings.nextInvoiceNumber + 1,
    });
    const totals = applyBillTotal(
      cartTotals(sale.items, sale.orderDiscount, sale.taxPercent),
      sale.billTotal,
      sale.taxPercent
    );
    useDataStore.getState().logActivity({
      userId: cashier?.id,
      action: "sale_created",
      description: `Sale ${invoiceNumber} completed for ${Math.round(totals.grandTotal)} · cashier ${cashier?.name ?? "-"} · salesman ${salesman?.name ?? "-"}.`,
    });
    const discountUsed = totals.totalDiscount > 0 || sale.items.some((item) => (item.originalPrice ?? item.unitPrice) !== item.unitPrice);
    if (discountUsed) {
      useDataStore.getState().logActivity({
        userId: cashier?.id,
        action: "discount_applied",
        description: `Price adjustment of ${Math.round(totals.totalDiscount || (saleOriginalDiff(sale.items, totals)))} applied on ${invoiceNumber}.`,
      });
    }
    const completed = useDataStore.getState().enrichSale(sale);
    useUiStore.getState().addNotification({
      title: `Receipt ready: ${invoiceNumber}`,
      body: "Sale completed. Print or download the receipt.",
      details: `Invoice ${invoiceNumber} is ready. Open it to print a copy or download a PDF for the customer.`,
      type: "sale",
      saleId: sale.id,
      href: `/sales?sale=${sale.id}`,
    });
    return completed;
  },

  returnSale(saleId, lines, { reason } = {}) {
    const store = useDataStore.getState();
    const current = store.sales.find((s) => s.id === saleId);
    if (!current) return { ok: false, error: "notFound" };
    if (!canReturnSale(current)) return { ok: false, error: "alreadyReturned" };

    const requested = (lines ?? [])
      .map((line) => ({
        productId: line.productId,
        quantity: Math.max(0, Number(line.quantity) || 0),
      }))
      .filter((line) => line.quantity > 0);
    if (!requested.length) return { ok: false, error: "nothingToReturn" };

    const cashier = useAuthStore.getState().user;
    const returnItems = [];
    let totalRefund = 0;
    const nextItems = current.items.map((item) => {
      const req = requested.find((line) => line.productId === item.productId);
      if (!req) return item;
      const qty = Math.min(remainingQty(item), req.quantity);
      if (!qty) return item;
      const refundAmount = refundForQuantity(item, qty, current);
      totalRefund += refundAmount;
      returnItems.push({
        productId: item.productId,
        name: item.name,
        articleNumber: item.articleNumber,
        quantity: qty,
        refundAmount,
        originalPrice: item.originalPrice ?? item.unitPrice,
        unitPrice: item.unitPrice,
      });
      requested.find((line) => line.productId === item.productId).quantity -= qty;
      return { ...item, returnedQty: (item.returnedQty || 0) + qty };
    });

    if (!returnItems.length) return { ok: false, error: "nothingToReturn" };

    const ret = {
      id: uniqueId("ret"),
      createdAt: new Date().toISOString(),
      cashierId: cashier?.id,
      cashierName: cashier?.name ?? "",
      items: returnItems,
      totalRefund: roundMoney(totalRefund),
      reason: String(reason || "").trim(),
    };
    const allReturned = nextItems.every((item) => remainingQty(item) <= 0);
    const status = allReturned ? "returned" : "partially_returned";
    const nextReturns = [...(current.returns ?? []), ret];
    // Sync this exact snapshot — do not re-read the store (a cloud snapshot can
    // overwrite local state mid-return and push a sale with empty `returns`).
    const nextSale = { ...current, items: nextItems, returns: nextReturns, status };

    store.updateSale(saleId, {
      items: nextItems,
      returns: nextReturns,
      status,
    });
    store.restoreStockForReturn(returnItems);
    void upsertCloudDoc(COLLECTIONS.sales, saleId, nextSale).catch((error) =>
      console.error("sale sync", error)
    );
    pushProducts([...new Set(returnItems.map((item) => item.productId).filter(Boolean))]);
    store.logActivity({
      userId: cashier?.id,
      action: "sale_returned",
      description: `Return on ${current.invoiceNumber} refunded ${Math.round(ret.totalRefund)}. Stock restored.`,
    });
    useUiStore.getState().addNotification({
      title: `Return processed: ${current.invoiceNumber}`,
      body: `Refund ${Math.round(ret.totalRefund)}. Stock restored.`,
      details: `Returned items on ${current.invoiceNumber}. Customer refund is the actual selling price, not the original tagged price.`,
      type: "sale",
      saleId,
      href: `/sales?sale=${saleId}`,
    });
    return { ok: true, sale: this.get(saleId), refund: ret };
  },

  async remove(saleId) {
    const user = useAuthStore.getState().user;
    if (!canDeleteSale(user?.role)) return { ok: false, error: "forbidden" };

    const store = useDataStore.getState();
    const current = store.sales.find((s) => s.id === saleId);
    if (!current) return { ok: false, error: "notFound" };

    const restoreLines = (current.items ?? [])
      .map((item) => ({
        productId: item.productId,
        quantity: remainingQty(item),
        color: item.color,
        size: item.size,
      }))
      .filter((line) => line.productId && line.quantity > 0);

    if (restoreLines.length) {
      store.restoreStockForReturn(restoreLines);
      pushProducts([...new Set(restoreLines.map((line) => line.productId))]);
    }

    store.removeSale(saleId);
    store.logActivity({
      userId: user?.id,
      action: "sale_deleted",
      description: `Deleted sale ${current.invoiceNumber}. Stock restored for unsold remainder.`,
    });

    try {
      await deleteCloudDoc(COLLECTIONS.sales, saleId);
      return { ok: true };
    } catch (error) {
      console.error("sale delete", error);
      return { ok: false, error: "network" };
    }
  },
};

function saleOriginalDiff(items, totals) {
  const original = (items ?? []).reduce(
    (sum, item) => sum + (Number(item.originalPrice ?? item.unitPrice) || 0) * (Number(item.quantity) || 0),
    0
  );
  return Math.max(0, original - (totals?.taxable || 0));
}
