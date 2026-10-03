"use client";

import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReceiptDocument } from "@/features/pos/receipt-document";
import { useI18n } from "@/i18n/provider";
import { useReceiptDownload } from "@/hooks/use-receipt-download";
import { printSaleReceipt } from "@/lib/print-invoice";

export { ReceiptDocument } from "@/features/pos/receipt-document";

export function InvoicePreview({ sale, style = "a4", onPrint }) {
  const { t } = useI18n();
  const { busy, downloadPdf, downloadPng } = useReceiptDownload();
  if (!sale) return null;
  const visibleNode = () => document.getElementById("invoice-print");

  const handlePrint = () => {
    if (onPrint) {
      onPrint();
      return;
    }
    printSaleReceipt({ sale, style, t });
  };

  return (
    <div>
      {style === "thermal" ? (
        <p className="no-print mb-2 text-xs text-muted">{t("invoice.thermalPrintTip")}</p>
      ) : null}
      <div className="overflow-auto rounded-[10px] border border-border bg-white">
        <ReceiptDocument sale={sale} style={style} />
      </div>
      <div className="no-print mt-4 flex flex-wrap justify-end gap-2">
        <Button
          variant="outline"
          disabled={busy}
          onClick={() =>
            downloadPng(sale, { style: "a4", element: style === "a4" ? visibleNode() : undefined })
          }
        >
          <Download className="h-4 w-4" />
          {t("invoice.downloadPng")}
        </Button>
        <Button
          disabled={busy}
          onClick={() =>
            downloadPdf(sale, { style: "a4", element: style === "a4" ? visibleNode() : undefined })
          }
        >
          <Download className="h-4 w-4" />
          {t("invoice.download")}
        </Button>
        <Button variant="outline" onClick={handlePrint}>
          <Printer className="h-4 w-4" />
          {t("invoice.print")}
        </Button>
      </div>
    </div>
  );
}
