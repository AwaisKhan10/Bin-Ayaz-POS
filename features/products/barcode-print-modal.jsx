"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Printer, RefreshCw } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { BarcodeMark } from "@/components/barcode/barcode-mark";
import { useI18n } from "@/i18n/provider";
import { useSettingsStore } from "@/store/settings.store";
import { productService } from "@/services/product.service";
import { generateProductBarcode, productScanCode } from "@/lib/barcode";
import { printProductBarcodes } from "@/lib/print-barcode";
import { formatMoney } from "@/lib/currency";

export function BarcodePrintModal({ product, open, onOpenChange }) {
  const { t } = useI18n();
  const currency = useSettingsStore((s) => s.settings.currency);
  const [copies, setCopies] = useState("1");
  const [code, setCode] = useState(() => productScanCode(product));

  if (!product) return null;

  const saveCode = (nextCode) => {
    const cleaned = String(nextCode || "").trim();
    if (!cleaned) {
      toast.error(t("products.barcodePrintFailed"));
      return null;
    }
    const saved = productService.update(product.id, { barcode: cleaned });
    setCode(cleaned);
    return saved;
  };

  const generate = () => {
    const next = generateProductBarcode(product.articleNumber || product.name);
    saveCode(next);
    toast.success(`${t("products.barcodeGenerated")}: ${next}`);
  };

  const print = () => {
    const saved = saveCode(code || productScanCode(product));
    if (!saved) return;
    const ok = printProductBarcodes(saved, {
      copies: Math.max(1, Math.min(50, Number(copies) || 1)),
      currency,
    });
    if (ok) {
      toast.success(t("products.barcodePrinted"));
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
      description={t("products.barcodePanelHint")}
    >
      <div className="space-y-4">
        <div className="rounded-[12px] border border-border bg-surface p-3">
          <p className="font-medium">{product.name}</p>
          <p className="mt-0.5 font-mono text-xs text-muted">{product.articleNumber}</p>
          <p className="mt-1 text-sm text-secondary">{formatMoney(product.salePrice, currency)}</p>
        </div>

        <div className="rounded-[12px] border border-border bg-white px-3 py-4 text-center">
          {code ? (
            <>
              <BarcodeMark value={code} height={64} width={1.7} className="mx-auto" />
              <p className="mt-2 font-mono text-sm tracking-wide">{code}</p>
            </>
          ) : (
            <p className="text-sm text-muted">{t("products.barcodeEmpty")}</p>
          )}
        </div>

        <Field label={`${t("products.barcode")} (${t("products.barcodeManual")})`}>
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="font-mono"
            placeholder={t("products.barcodePlaceholder")}
          />
        </Field>

        <Field label={t("products.barcodeCopies")}>
          <Input
            type="number"
            min={1}
            max={50}
            value={copies}
            onChange={(e) => setCopies(e.target.value)}
            className="w-28"
          />
        </Field>

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={generate}>
            <RefreshCw className="h-4 w-4" />
            {t("products.generateBarcode")}
          </Button>
          <Button type="button" onClick={print}>
            <Printer className="h-4 w-4" />
            {t("products.printBarcode")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
