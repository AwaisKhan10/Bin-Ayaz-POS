"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Printer } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { BarcodeLabelPreview } from "@/components/barcode/label-preview";
import { useI18n } from "@/i18n/provider";
import { printBarcodeLabels } from "@/lib/print-barcode";
import { BRAND } from "@/config/brand";
import { splitLabels, stockRows, variantKey } from "@/lib/variants";
import { Select } from "@/components/ui/select";

export function BarcodePrintModal({ product, open, onOpenChange }) {
  const { t } = useI18n();
  const colors = splitLabels(product?.color, product?.colors);
  const sizes = splitLabels(product?.size, product?.sizes);
  const variants = stockRows(product);
  const [copies, setCopies] = useState("1");
  const [color, setColor] = useState(() => colors[0] || product?.color || "");
  const [size, setSize] = useState(() => sizes[0] || product?.size || "");

  const activeVariant = useMemo(() => {
    if (!product) return null;
    return (
      variants.find((row) => variantKey(row.color, row.size) === variantKey(color, size)) ||
      variants[0] ||
      null
    );
  }, [product, variants, color, size]);

  const code = activeVariant?.barcode || product?.barcode || "";

  useEffect(() => {
    if (!open || !product) return;
    setColor(colors[0] || product.color || "");
    setSize(sizes[0] || product.size || "");
    setCopies("1");
  }, [open, product?.id]);

  if (!product) return null;

  const printOne = () => {
    if (!code) {
      toast.error(t("products.barcodePrintFailed"));
      return;
    }
    const ok = printBarcodeLabels(
      [
        {
          brand: BRAND.shortName,
          article: activeVariant?.sku || product.articleNumber,
          barcode: code,
          color: activeVariant?.color || color,
          size: activeVariant?.size || size,
        },
      ],
      { copies: Math.max(1, Math.min(100, Number(copies) || 1)) }
    );
    if (ok) {
      toast.success(t("products.barcodePrinted"));
      onOpenChange?.(false);
    } else {
      toast.error(t("products.barcodePrintFailed"));
    }
  };

  const printAll = () => {
    const rows = variants.filter((row) => row.barcode);
    if (!rows.length) {
      toast.error(t("products.barcodePrintFailed"));
      return;
    }
    const entries = rows.map((row) => ({
      brand: BRAND.shortName,
      article: row.sku || product.articleNumber,
      barcode: row.barcode,
      color: row.color,
      size: row.size,
    }));
    const ok = printBarcodeLabels(entries, {
      copies: Math.max(1, Math.min(20, Number(copies) || 1)),
    });
    if (ok) {
      toast.success(t("products.barcodePrintedAll"));
      onOpenChange?.(false);
    } else {
      toast.error(t("products.barcodePrintFailed"));
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t("products.barcodePanel")}
      description={t("barcodes.sizeHint")}
    >
      <div className="space-y-4">
        <div className="flex justify-center bg-[#f3f3f3] py-4">
          <BarcodeLabelPreview
            brand={BRAND.shortName}
            article={activeVariant?.sku || product.articleNumber}
            barcode={code}
            color={color}
            size={size}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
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
        </div>

        <Field label={t("products.barcode")}>
          <Input value={code} readOnly className="font-mono" />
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

        <div className="flex flex-wrap justify-end gap-2">
          {variants.length > 1 ? (
            <Button type="button" variant="outline" onClick={printAll}>
              <Printer className="h-4 w-4" />
              {t("products.printAllBarcodes")}
            </Button>
          ) : null}
          <Button type="button" onClick={printOne}>
            <Printer className="h-4 w-4" />
            {t("products.printBarcode")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
