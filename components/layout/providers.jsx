"use client";

import { useEffect } from "react";
import { ThemeProvider } from "next-themes";
import { I18nProvider, useI18n } from "@/i18n/provider";
import { Toaster } from "sonner";
import { InvoiceCaptureProvider } from "@/features/pos/invoice-capture";
import { FirebaseProvider } from "@/components/layout/firebase-provider";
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

export function Providers({ children }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <I18nProvider>
        <LocaleSync>
          <StoreHydration />
          <FirebaseProvider>
            <InvoiceCaptureProvider>
              {children}
            </InvoiceCaptureProvider>
          </FirebaseProvider>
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
