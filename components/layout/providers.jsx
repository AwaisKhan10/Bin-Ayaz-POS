"use client";

import { useEffect } from "react";
import { ThemeProvider } from "next-themes";
import { I18nProvider, useI18n } from "@/i18n/provider";
import { Toaster } from "sonner";
import { NOTIFICATIONS } from "@/mock/activity";
import { InvoiceCaptureProvider } from "@/features/pos/invoice-capture";
import { useUiStore } from "@/store/ui.store";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { useCartStore } from "@/store/cart.store";
import { useSettingsStore } from "@/store/settings.store";

function LocaleSync({ children }) {
  const { locale, dir } = useI18n();
  useEffect(() => {
    document.documentElement.lang = locale === "ur" ? "ur" : "en";
    document.documentElement.dir = dir;
  }, [locale, dir]);
  return children;
}

function StoreHydration() {
  useEffect(() => {
    useAuthStore.persist.rehydrate();
    useUiStore.persist.rehydrate();
    useDataStore.persist.rehydrate();
    useCartStore.persist.rehydrate();
    useSettingsStore.persist.rehydrate();
  }, []);
  return null;
}

function NotificationSeed() {
  const hydrated = useUiStore((s) => s.hydrated);
  const setNotifications = useUiStore((s) => s.setNotifications);
  useEffect(() => {
    if (!hydrated) return;
    const current = useUiStore.getState().notifications;
    if (!current.length) {
      setNotifications(NOTIFICATIONS);
      return;
    }
    const patched = current.map((n) => {
      const src = NOTIFICATIONS.find((m) => m.id === n.id);
      return src ? { ...src, read: n.read } : n;
    });
    const missing = NOTIFICATIONS.filter((n) => !current.some((c) => c.id === n.id));
    setNotifications([...missing, ...patched]);
  }, [hydrated, setNotifications]);
  return null;
}

export function Providers({ children }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <I18nProvider>
        <LocaleSync>
          <StoreHydration />
          <NotificationSeed />
          <InvoiceCaptureProvider>
            {children}
          </InvoiceCaptureProvider>
          <Toaster
            richColors
            position="top-center"
            toastOptions={{
              className: "font-sans",
            }}
          />
        </LocaleSync>
      </I18nProvider>
    </ThemeProvider>
  );
}
