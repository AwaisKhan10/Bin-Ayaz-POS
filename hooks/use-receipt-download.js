"use client";

import { useState } from "react";
import { toast } from "sonner";
import { downloadReceiptPdf, downloadReceiptPng, receiptLabels } from "@/lib/download-receipt";
import { useI18n } from "@/i18n/provider";
import { useSettingsStore } from "@/store/settings.store";
import { useInvoiceCapture } from "@/features/pos/invoice-capture";

export function useReceiptDownload() {
  const { t } = useI18n();
  const settings = useSettingsStore((s) => s.settings);
  const capture = useInvoiceCapture();
  const [busy, setBusy] = useState(false);

  const run = async (work) => {
    if (busy) return;
    setBusy(true);
    toast.message(t("invoice.downloading"));
    try {
      await work();
      toast.success(t("invoice.downloaded"));
    } catch {
      toast.error(t("invoice.downloadFailed"));
    } finally {
      capture.release?.();
      setBusy(false);
    }
  };

  const nodeFor = async (sale, style, element) => {
    if (element) return element;
    return capture.captureNode(sale, style);
  };

  const downloadPdf = (sale, { style = "a4", element } = {}) =>
    run(async () => {
      const node = await nodeFor(sale, style, element);
      await downloadReceiptPdf({
        sale,
        settings,
        labels: receiptLabels(t, sale.paymentMethod),
        style,
        element: node,
      });
    });

  const downloadPng = (sale, { style = "a4", element } = {}) =>
    run(async () => {
      const node = await nodeFor(sale, style, element);
      await downloadReceiptPng({ sale, style, element: node });
    });

  return { busy, downloadPdf, downloadPng };
}
