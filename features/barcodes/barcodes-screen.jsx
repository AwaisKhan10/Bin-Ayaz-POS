"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Barcode, Printer, Search } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProductThumb } from "@/components/products/product-thumb";
import { BarcodeLabelPreview } from "@/components/barcode/label-preview";
import { useI18n } from "@/i18n/provider";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { productService } from "@/services/product.service";
import { canManageProducts } from "@/lib/permissions";
import { printBarcodeLabels } from "@/lib/print-barcode";
import { BRAND } from "@/config/brand";
import { formatMoney } from "@/lib/currency";
import { useSettingsStore } from "@/store/settings.store";
import { findStock, splitLabels, stockRows } from "@/lib/variants";
import { enrichVariantMatrix } from "@/lib/variant-codes";
import { cn } from "@/lib/utils";

const SETUP_KEY = "bin-ayaz.barcode-printer-setup-v5";

export function BarcodesScreen() {
  const { t } = useI18n();
  const role = useAuthStore((s) => s.user?.role);
  const products = useDataStore((s) => s.products);
  const currency = useSettingsStore((s) => s.settings.currency);
  const allowed = canManageProducts(role);

  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [color, setColor] = useState("");
  const [size, setSize] = useState("");
  const [copies, setCopies] = useState("1");
  const [showSetup, setShowSetup] = useState(false);

  useEffect(() => {
    try {
      setShowSetup(localStorage.getItem(SETUP_KEY) !== "1");
    } catch {
      setShowSetup(true);
    }
  }, []);

  const hideSetup = () => {
    try {
      localStorage.setItem(SETUP_KEY, "1");
    } catch {
      /* ignore */
    }
    setShowSetup(false);
  };

  const filtered = useMemo(() => {
    void products;
    return productService.list({ query }).slice(0, 40);
  }, [products, query]);

  const selected = useMemo(
    () => products.find((p) => p.id === selectedId) || null,
    [products, selectedId]
  );

  const colors = selected ? splitLabels(selected.color, selected.colors) : [];
  const sizes = selected ? splitLabels(selected.size, selected.sizes) : [];
  const variants = selected ? stockRows(selected) : [];

  const activeVariant = useMemo(() => {
    if (!selected) return null;
    return (
      findStock(variants, color, size) ||
      variants[0] ||
      null
    );
  }, [selected, variants, color, size]);

  const barcode = activeVariant?.barcode || selected?.barcode || "";
  const sku = activeVariant?.sku || selected?.articleNumber || "";

  const pickProduct = (product) => {
    setSelectedId(product.id);
    const nextColors = splitLabels(product.color, product.colors);
    const nextSizes = splitLabels(product.size, product.sizes);
    const rows = stockRows(product);
    const first = rows[0];
    setColor(first?.color || nextColors[0] || product.color || "");
    setSize(first?.size || nextSizes[0] || product.size || "");
  };

  const ensureVariantBarcodes = (product) => {
    const nextColors = splitLabels(product.color, product.colors);
    const nextSizes = splitLabels(product.size, product.sizes);
    if (!nextColors.length || !nextSizes.length) return product;
    const previous = Array.isArray(product.variants) ? product.variants : [];
    const variantsNext = enrichVariantMatrix(
      product.articleNumber,
      nextColors,
      nextSizes,
      previous
    );
    const missing = variantsNext.some((row) => !row.barcode || !row.sku);
    const incomplete = previous.length !== variantsNext.length || missing;
    if (!incomplete && previous.every((row) => row.barcode && row.sku)) return product;
    return productService.update(product.id, {
      colors: nextColors,
      sizes: nextSizes,
      variants: variantsNext,
      barcode: variantsNext[0]?.barcode || product.barcode,
    });
  };

  const printRows = (product, rows, count) => {
    const entries = rows
      .filter((row) => row.barcode)
      .map((row) => ({
        brand: BRAND.shortName,
        article: row.sku || product.articleNumber,
        barcode: row.barcode,
        color: row.color,
        size: row.size,
      }));
    if (!entries.length) {
      toast.error(t("products.barcodePrintFailed"));
      return false;
    }
    return printBarcodeLabels(entries, {
      copies: Math.max(1, Math.min(100, Number(count) || 1)),
    });
  };

  const printProduct = (product) => {
    if (!product) {
      toast.error(t("barcodes.needProduct"));
      return;
    }
    const ready = ensureVariantBarcodes(product);
    const rows = stockRows(ready);
    if (rows.length > 1) {
      const ok = printRows(ready, rows, 1);
      if (ok) toast.success(t("products.barcodePrintedAll"));
      else toast.error(t("products.barcodePrintFailed"));
      return;
    }
    const row = rows[0] || {
      barcode: ready.barcode,
      sku: ready.articleNumber,
      color: splitLabels(ready.color, ready.colors)[0] || "",
      size: splitLabels(ready.size, ready.sizes)[0] || "",
    };
    const ok = printRows(ready, [row], 1);
    if (ok) toast.success(t("products.barcodePrinted"));
    else toast.error(t("products.barcodePrintFailed"));
  };

  const print = () => {
    if (!selected) {
      toast.error(t("barcodes.needProduct"));
      return;
    }
    const ready = ensureVariantBarcodes(selected);
    const rows = stockRows(ready);
    const row =
      findStock(rows, color, size) ||
      rows[0] || {
        barcode: ready.barcode,
        sku: ready.articleNumber,
        color,
        size,
      };
    if (ready.id === selectedId && rows.length) {
      const match = findStock(rows, color, size);
      if (match) {
        setColor(match.color);
        setSize(match.size);
      }
    }
    const ok = printRows(ready, [row], copies);
    if (ok) toast.success(t("products.barcodePrinted"));
    else toast.error(t("products.barcodePrintFailed"));
  };

  const printAll = () => {
    if (!selected) {
      toast.error(t("barcodes.needProduct"));
      return;
    }
    const ready = ensureVariantBarcodes(selected);
    const ok = printRows(ready, stockRows(ready), copies);
    if (ok) toast.success(t("products.barcodePrintedAll"));
    else toast.error(t("products.barcodePrintFailed"));
  };

  if (!allowed) {
    return <EmptyState icon={Barcode} title={t("products.noAccess")} />;
  }

  return (
    <div>
      <PageHeader title={t("barcodes.title")} subtitle={t("barcodes.subtitle")} />

      {showSetup ? (
        <Card className="mb-4 border-amber-200 bg-amber-50 p-4 text-sm dark:border-amber-900/50 dark:bg-amber-950/30">
          <p className="font-medium">{t("barcodes.setupTitle")}</p>
          <p className="mt-1 text-muted">{t("barcodes.setupBody")}</p>
          <ol className="mt-3 list-decimal space-y-1.5 ps-5 text-[13px] leading-snug">
            <li>{t("barcodes.setup1")}</li>
            <li>{t("barcodes.setup2")}</li>
            <li>{t("barcodes.setup3")}</li>
            <li>{t("barcodes.setup4")}</li>
          </ol>
          <div className="mt-3">
            <Button type="button" variant="outline" size="sm" onClick={hideSetup}>
              {t("barcodes.setupDone")}
            </Button>
          </div>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="p-4">
          <Field label={t("barcodes.findProduct")}>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input
                className="pl-9"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("barcodes.searchPlaceholder")}
              />
            </div>
          </Field>

          <div className="mt-3 max-h-[320px] space-y-1 overflow-auto rounded-[10px] border border-border">
            {filtered.length ? (
              filtered.map((product) => {
                const active = product.id === selectedId;
                return (
                  <div
                    key={product.id}
                    className={cn(
                      "flex w-full items-center gap-2 px-2 py-2 hover:bg-surface-2",
                      active && "bg-brand-soft"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => pickProduct(product)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-start"
                    >
                      <ProductThumb product={product} className="h-10 w-10 shrink-0 rounded-md" sizes="40px" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{product.name}</p>
                        <p className="font-mono text-[11px] text-muted">{product.articleNumber}</p>
                      </div>
                      <p className="text-xs text-secondary">{formatMoney(product.salePrice, currency)}</p>
                    </button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      title={t("products.printBarcode")}
                      onClick={() => printProduct(product)}
                    >
                      <Printer className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                );
              })
            ) : (
              <p className="p-4 text-sm text-muted">{t("barcodes.noProducts")}</p>
            )}
          </div>

          {selected ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label={t("products.article")}>
                <Input value={selected.articleNumber || ""} readOnly className="font-mono" />
              </Field>
              <Field label={t("products.sku")}>
                <Input value={sku} readOnly className="font-mono" />
              </Field>
              <Field label={t("products.color")}>
                {colors.length > 1 ? (
                  <Select value={color} onChange={(e) => setColor(e.target.value)}>
                    {colors.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <Input value={color} readOnly />
                )}
              </Field>
              <Field label={t("products.size")}>
                {sizes.length > 1 ? (
                  <Select value={size} onChange={(e) => setSize(e.target.value)}>
                    {sizes.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <Input value={size} readOnly />
                )}
              </Field>
              <Field label={t("products.barcode")} className="sm:col-span-2">
                <Input value={barcode} readOnly className="font-mono" />
                <p className="mt-1.5 text-[11px] text-muted">{t("products.variantPrintHint")}</p>
              </Field>
              <Field label={t("products.barcodeCopies")}>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={copies}
                  onChange={(e) => setCopies(e.target.value)}
                  className="w-28"
                />
              </Field>
              <div className="flex flex-wrap items-end gap-2 sm:justify-end">
                {variants.length > 1 ? (
                  <Button type="button" variant="outline" onClick={printAll}>
                    <Printer className="h-4 w-4" />
                    {t("products.printAllBarcodes")}
                  </Button>
                ) : null}
                <Button type="button" onClick={print}>
                  <Printer className="h-4 w-4" />
                  {t("products.printBarcode")}
                </Button>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted">{t("barcodes.pickHint")}</p>
          )}
        </Card>

        <Card className="p-4">
          <p className="text-sm font-medium">{t("barcodes.preview")}</p>
          <p className="mt-1 text-xs text-muted">{t("barcodes.sizeHint")}</p>
          <div className="mt-4 flex justify-center bg-[#f3f3f3] py-6">
            <BarcodeLabelPreview
              brand={BRAND.shortName}
              article={sku}
              barcode={barcode}
              color={color}
              size={size}
            />
          </div>
          <p className="mt-3 text-[11px] text-muted">{t("barcodes.printTip")}</p>
        </Card>
      </div>
    </div>
  );
}
