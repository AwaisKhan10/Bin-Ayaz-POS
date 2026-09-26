import { roundMoney } from "@/lib/currency";

export function itemSubtotal(unitPrice, quantity) {
  return roundMoney((Number(unitPrice) || 0) * (Number(quantity) || 0));
}

export function itemDiscountAmount(unitPrice, quantity, discount) {
  const subtotal = itemSubtotal(unitPrice, quantity);
  const value = Number(discount?.value) || 0;
  if (!value) return 0;
  if (discount?.type === "percent") {
    return roundMoney(subtotal * (value / 100));
  }
  return roundMoney(Math.min(value, subtotal));
}

export function itemFinalAmount(unitPrice, quantity, discount) {
  return roundMoney(
    itemSubtotal(unitPrice, quantity) - itemDiscountAmount(unitPrice, quantity, discount)
  );
}

export function itemProfit(salePrice, costPrice, quantity, discount) {
  const soldFor = itemFinalAmount(salePrice, quantity, discount);
  const cost = roundMoney((Number(costPrice) || 0) * (Number(quantity) || 0));
  return roundMoney(soldFor - cost);
}

export function cartTotals(items, orderDiscount, taxPercent = 0) {
  const safeItems = items ?? [];
  const itemsSubtotal = roundMoney(
    safeItems.reduce((sum, item) => sum + itemSubtotal(item.unitPrice, item.quantity), 0)
  );
  const itemsDiscount = roundMoney(
    safeItems.reduce(
      (sum, item) => sum + itemDiscountAmount(item.unitPrice, item.quantity, item.discount),
      0
    )
  );
  const afterItemDiscount = roundMoney(itemsSubtotal - itemsDiscount);
  const orderDiscountAmount =
    orderDiscount?.type === "percent"
      ? roundMoney(afterItemDiscount * ((Number(orderDiscount.value) || 0) / 100))
      : roundMoney(Math.min(Number(orderDiscount?.value) || 0, afterItemDiscount));
  const taxable = roundMoney(afterItemDiscount - orderDiscountAmount);
  const tax = roundMoney(taxable * ((Number(taxPercent) || 0) / 100));
  const grandTotal = roundMoney(taxable + tax);
  const totalQuantity = safeItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const totalDiscount = roundMoney(itemsDiscount + orderDiscountAmount);

  return {
    itemsSubtotal,
    itemsDiscount,
    orderDiscountAmount,
    totalDiscount,
    taxable,
    tax,
    grandTotal,
    totalQuantity,
  };
}

export function changeDue(grandTotal, cashReceived) {
  return roundMoney(Math.max(0, (Number(cashReceived) || 0) - (Number(grandTotal) || 0)));
}

export function saleProfit(items) {
  return roundMoney(
    (items ?? []).reduce(
      (sum, item) =>
        sum + itemProfit(item.unitPrice, item.costPrice, item.quantity, item.discount),
      0
    )
  );
}
