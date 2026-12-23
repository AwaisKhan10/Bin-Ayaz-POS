"use client";

import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n/provider";
import { salesService } from "@/services/sales.service";
import { canReturnSale } from "@/lib/sales";
import { useBarcodeBuffer, useScanAutoSubmit } from "@/hooks/use-barcode";

export function ProcessReturnBar({ onOpenReturn }) {
  const { t } = useI18n();
  const [invoice, setInvoice] = useState("");
  const lastScanRef = useRef({ code: "", at: 0 });

  const openInvoice = useCallback(
    (code) => {
      const raw = String(code || "").trim();
      if (!raw) return;
      const now = Date.now();
      if (lastScanRef.current.code === raw && now - lastScanRef.current.at < 900) return;
      lastScanRef.current = { code: raw, at: now };

      const sale = salesService.findByInvoice(raw);
      if (!sale) {
        toast.error(`${t("sales.invoiceNotFound")} (${raw || "—"})`);
        return;
      }
      setInvoice(sale.invoiceNumber || raw);
      if (!canReturnSale(sale)) {
        toast.error(t("sales.alreadyReturned"));
        return;
      }
      onOpenReturn?.(sale);
      toast.success(`${t("sales.scanOpenedReturn")} · ${sale.invoiceNumber}`);
    },
    [onOpenReturn, t]
  );

  useBarcodeBuffer(openInvoice, true);
  useScanAutoSubmit(invoice, openInvoice, { minLength: 5, idleMs: 110 });

  return (
    <div className="mb-4 rounded-[12px] border border-border bg-card p-3">
      <p className="mb-2 text-sm font-semibold">{t("returnsPage.processTitle")}</p>
      <p className="mb-3 text-xs text-secondary">{t("returnsPage.processHint")}</p>
      <div className="flex flex-wrap gap-2">
        <Input
          className="max-w-xs"
          placeholder={t("returnsPage.scanInvoice")}
          value={invoice}
          onChange={(e) => setInvoice(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            const value = String(e.currentTarget.value || "").trim();
            if (!value) return;
            e.preventDefault();
            openInvoice(value);
          }}
        />
        <Button type="button" onClick={() => openInvoice(invoice)}>
          <Undo2 className="h-4 w-4" />
          {t("sales.return")}
        </Button>
      </div>
    </div>
  );
}
