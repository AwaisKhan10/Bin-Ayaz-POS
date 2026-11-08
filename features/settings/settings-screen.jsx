"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import Image from "next/image";
import { useTheme } from "next-themes";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { BRAND } from "@/config/brand";
import { useI18n } from "@/i18n/provider";
import { useUiStore } from "@/store/ui.store";
import { useSettingsStore } from "@/store/settings.store";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { canManageSettings } from "@/lib/permissions";
import { readAdminCredentials, writeAdminCredentials } from "@/lib/admin-credentials";
import { printSetupSampleReceipt } from "@/lib/print-invoice";
import {
  clearSavedUsbPrinter,
  connectUsbThermalPrinter,
  isDirectUsbPrintReady,
  readSavedUsbPrinter,
} from "@/lib/usb-thermal-printer";

export function SettingsScreen() {
  const { t, locale } = useI18n();
  const { theme, setTheme } = useTheme();
  const settings = useSettingsStore((s) => s.settings);
  const update = useSettingsStore((s) => s.updateSettings);
  const setLocale = useUiStore((s) => s.setLocale);
  const role = useAuthStore((s) => s.user?.role);
  const locked = !canManageSettings(role);
  const [adminKey, setAdminKey] = useState("");
  const [adminConfigured, setAdminConfigured] = useState(false);
  const [adminKeyEditing, setAdminKeyEditing] = useState(false);
  const [usbReady, setUsbReady] = useState(false);
  const [usbLabel, setUsbLabel] = useState("");

  useEffect(() => {
    const raw = readAdminCredentials();
    const hasKey = Boolean(raw);
    setAdminConfigured(hasKey);
    setAdminKey("");
    setAdminKeyEditing(!hasKey);
  }, []);

  useEffect(() => {
    const saved = readSavedUsbPrinter();
    setUsbLabel(saved?.productName || "");
    isDirectUsbPrintReady()
      .then((ready) => setUsbReady(ready))
      .catch(() => setUsbReady(false));
  }, []);

  const save = (patch) => {
    update(patch);
    const settings = { ...useSettingsStore.getState().settings, ...patch };
    import("@/lib/firebase/cloud").then(({ COLLECTIONS, upsertCloudDoc }) => {
      upsertCloudDoc(COLLECTIONS.settings, "app", settings).catch((error) =>
        console.error("settings sync", error)
      );
    });
    toast.success(t("settings.saved"));
  };

  const saveAdminKey = () => {
    const ok = writeAdminCredentials(adminKey);
    if (!ok) {
      toast.error(t("settings.adminKeyInvalid"));
      return;
    }
    const hasKey = Boolean(String(adminKey || "").trim());
    setAdminConfigured(hasKey);
    setAdminKey("");
    setAdminKeyEditing(!hasKey);
    toast.success(t("settings.adminKeySaved"));
  };

  return (
    <div>
      <PageHeader title={t("settings.title")} subtitle={t("settings.subtitle")} />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={t("settings.general")} />
          <div className="space-y-3">
            <Field label={t("settings.company")}>
              <Input defaultValue={settings.companyName} disabled={locked} onBlur={(e) => save({ companyName: e.target.value })} />
            </Field>
            <Field label={t("settings.logo")}>
              <div className="flex items-center gap-3">
                <Image src={BRAND.logoSrc} alt={BRAND.logoAlt} width={160} height={113} className="h-auto w-40 object-contain" />
                <p className="text-xs text-secondary">Bin Ayaz Fashion brand mark.</p>
              </div>
            </Field>
            <Field label={t("settings.currency")}>
              <Select defaultValue={settings.currency} disabled={locked} onChange={(e) => save({ currency: e.target.value })}>
                <option value="PKR">PKR</option>
                <option value="USD">USD</option>
              </Select>
            </Field>
            <Field label={t("settings.timezone")}>
              <Input defaultValue={settings.timezone} disabled={locked} onBlur={(e) => save({ timezone: e.target.value })} />
            </Field>
          </div>
        </Card>
        <Card>
          <CardHeader title={t("settings.pos")} />
          <div className="space-y-3">
            <Field label={t("settings.receiptPrint")}>
              <Select
                defaultValue={settings.defaultReceiptStyle || "thermal"}
                disabled={locked}
                onChange={(e) => save({ defaultReceiptStyle: e.target.value })}
              >
                <option value="thermal">{t("settings.receiptThermal")}</option>
                <option value="a4">{t("settings.receiptPos")}</option>
              </Select>
              <p className="mt-1 text-xs text-secondary">{t("settings.receiptPrintHint")}</p>
            </Field>
            <Field label={t("settings.printMethod")}>
              <Select
                defaultValue={settings.printMethod === "browser" ? "browser" : "usb"}
                disabled={locked}
                onChange={(e) => save({ printMethod: e.target.value })}
              >
                <option value="usb">{t("settings.printMethodUsb")}</option>
                <option value="browser">{t("settings.printMethodBrowser")}</option>
              </Select>
              <p className="mt-1 text-xs text-secondary">{t("settings.printMethodHint")}</p>
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                defaultChecked={settings.autoPrintOnComplete !== false}
                disabled={locked}
                onChange={(e) => save({ autoPrintOnComplete: e.target.checked })}
              />
              {t("settings.autoPrint")}
            </label>
            <p className="text-xs text-secondary">{t("settings.autoPrintHint")}</p>
            <div className="rounded-md border border-border bg-surface-2 p-3 space-y-3">
              <p className="text-sm font-medium">{t("settings.usbTitle")}</p>
              <p className="text-xs text-secondary">{t("settings.usbHint")}</p>
              <p className="text-xs text-secondary">
                {usbReady
                  ? `${t("settings.usbConnected")}${usbLabel ? `: ${usbLabel}` : ""}`
                  : t("settings.usbMissing")}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={locked}
                  onClick={async () => {
                    try {
                      const info = await connectUsbThermalPrinter();
                      setUsbReady(true);
                      setUsbLabel(info.productName || "");
                      save({ printMethod: "usb" });
                      toast.success(t("settings.usbConnectOk"));
                    } catch (error) {
                      if (error?.name === "NotFoundError") return;
                      console.error(error);
                      toast.error(t("settings.usbConnectFail"));
                    }
                  }}
                >
                  {t("settings.usbConnect")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={locked || !usbReady}
                  onClick={() => {
                    clearSavedUsbPrinter();
                    setUsbReady(false);
                    setUsbLabel("");
                    toast.success(t("settings.usbCleared"));
                  }}
                >
                  {t("settings.usbClear")}
                </Button>
              </div>
            </div>
            <div className="rounded-md border border-border bg-surface-2 p-3 space-y-3">
              <p className="text-sm font-medium">{t("settings.printSetupTitle")}</p>
              <p className="text-xs text-secondary">{t("settings.printSetupHint")}</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label={t("settings.receiptChars")}>
                  <Input
                    type="number"
                    defaultValue={settings.receiptCharsPerLine ?? 42}
                    disabled={locked}
                    onBlur={(e) =>
                      save({
                        receiptCharsPerLine: Math.min(48, Math.max(24, Number(e.target.value) || 42)),
                      })
                    }
                  />
                </Field>
                <Field label={t("settings.receiptMargin")}>
                  <Input
                    type="number"
                    defaultValue={settings.receiptLeftMargin ?? 0}
                    disabled={locked}
                    onBlur={(e) =>
                      save({
                        receiptLeftMargin: Math.min(12, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                  />
                </Field>
                <Field label={t("settings.receiptFeed")}>
                  <Input
                    type="number"
                    defaultValue={settings.receiptFeedLines ?? 3}
                    disabled={locked}
                    onBlur={(e) =>
                      save({
                        receiptFeedLines: Math.min(8, Math.max(1, Number(e.target.value) || 3)),
                      })
                    }
                  />
                </Field>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={locked}
                onClick={async () => {
                  const result = await printSetupSampleReceipt(t);
                  if (result?.method === "usb" && result.ok) {
                    toast.success(t("settings.usbTestOk"));
                  } else if (result?.ok) {
                    toast.message(t("settings.printSetupOpened"));
                  } else {
                    toast.error(t("settings.usbPrintNeeded"));
                  }
                }}
              >
                {t("settings.printSetupButton")}
              </Button>
            </div>
            <Field label={t("settings.footer")}>
              <Textarea defaultValue={settings.receiptFooter} disabled={locked} onBlur={(e) => save({ receiptFooter: e.target.value })} />
            </Field>
            <Field label={t("settings.tax")}>
              <Input type="number" defaultValue={settings.taxPercent} disabled={locked} onBlur={(e) => save({ taxPercent: Number(e.target.value) || 0 })} />
            </Field>
            <Field label={t("settings.defaultDiscount")}>
              <Input type="number" defaultValue={settings.defaultDiscountPercent} disabled={locked} onBlur={(e) => save({ defaultDiscountPercent: Number(e.target.value) || 0 })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("settings.prefix")}>
                <Input defaultValue={settings.invoicePrefix} disabled={locked} onBlur={(e) => save({ invoicePrefix: e.target.value })} />
              </Field>
              <Field label={t("settings.nextNumber")}>
                <Input
                  type="number"
                  defaultValue={settings.nextInvoiceNumber}
                  disabled={locked}
                  onBlur={(e) => {
                    const typed = Number(e.target.value) || 1;
                    const prefix = String(settings.invoicePrefix || "BA").trim() || "BA";
                    const sales = useDataStore.getState().sales;
                    const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-(\\d+)$`, "i");
                    let maxUsed = 0;
                    for (const sale of sales) {
                      const m = String(sale?.invoiceNumber || "").trim().match(re);
                      if (m) maxUsed = Math.max(maxUsed, Number(m[1]) || 0);
                    }
                    const next = Math.max(typed, maxUsed + 1);
                    e.target.value = String(next);
                    save({ nextInvoiceNumber: next });
                  }}
                />
              </Field>
            </div>
          </div>
        </Card>
        <Card>
          <CardHeader title={t("settings.inventory")} />
          <Field label={t("settings.threshold")}>
            <Input type="number" defaultValue={settings.lowStockThreshold} disabled={locked} onBlur={(e) => save({ lowStockThreshold: Number(e.target.value) || 0 })} />
          </Field>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              defaultChecked={settings.allowNegativeStock}
              disabled={locked}
              onChange={(e) => save({ allowNegativeStock: e.target.checked })}
            />
            {t("settings.negativeStock")}
          </label>
        </Card>
        <Card>
          <CardHeader title={t("settings.appearance")} />
          <div className="flex gap-2">
            {["light", "dark", "system"].map((value) => (
              <Button key={value} variant={theme === value ? "primary" : "outline"} onClick={() => setTheme(value)}>
                {t(`header.theme${value[0].toUpperCase()}${value.slice(1)}`)}
              </Button>
            ))}
          </div>
          <div className="mt-6">
            <CardHeader title={t("settings.language")} />
            <div className="flex gap-2">
              <Button
                variant={locale === "en" ? "primary" : "outline"}
                onClick={() => {
                  setLocale("en");
                  save({ language: "en" });
                }}
              >
                English
              </Button>
              <Button
                variant={locale === "ur" ? "primary" : "outline"}
                onClick={() => {
                  setLocale("ur");
                  save({ language: "ur" });
                }}
              >
                اردو
              </Button>
            </div>
          </div>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title={t("settings.adminKeyTitle")} subtitle={t("settings.adminKeySubtitle")} />
          <div className="space-y-3">
            {adminConfigured && !adminKeyEditing ? (
              <>
                <p className="text-sm text-secondary">{t("settings.adminKeyReady")}</p>
                <div
                  className="pointer-events-none select-none rounded-md border border-border bg-surface-2 px-3 py-2.5 text-sm text-secondary"
                  aria-hidden="true"
                >
                  {t("settings.adminKeyLocked")}
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={locked}
                    onClick={() => {
                      setAdminKey("");
                      setAdminKeyEditing(true);
                    }}
                  >
                    {t("common.edit")}
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-secondary">{t("settings.adminKeyHint")}</p>
                {!adminConfigured ? (
                  <p className="text-xs text-secondary">{t("settings.adminKeyMissing")}</p>
                ) : null}
                <Field label={t("settings.adminKeyLabel")}>
                  <Textarea
                    rows={6}
                    disabled={locked}
                    value={adminKey}
                    onChange={(e) => setAdminKey(e.target.value)}
                    placeholder='{"type":"service_account","project_id":"bin-ayaz",...}'
                    className="font-mono text-xs"
                  />
                </Field>
                <div className="flex justify-end gap-2">
                  {adminConfigured ? (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={locked}
                      onClick={() => {
                        setAdminKey("");
                        setAdminKeyEditing(false);
                      }}
                    >
                      {t("common.cancel")}
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    disabled={locked}
                    onClick={() => {
                      setAdminKey("");
                      writeAdminCredentials("");
                      setAdminConfigured(false);
                      setAdminKeyEditing(true);
                      toast.success(t("settings.adminKeyCleared"));
                    }}
                  >
                    {t("common.reset")}
                  </Button>
                  <Button type="button" disabled={locked} onClick={saveAdminKey}>
                    {t("common.save")}
                  </Button>
                </div>
              </>
            )}
          </div>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title={t("settings.permissions")} subtitle="Frontend permission ceilings. Backend must enforce these later." />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("settings.cashierDiscount")}>
              <Input defaultValue={5} disabled />
            </Field>
            <Field label={t("settings.managerDiscount")}>
              <Input defaultValue={20} disabled />
            </Field>
          </div>
        </Card>
      </div>
    </div>
  );
}
