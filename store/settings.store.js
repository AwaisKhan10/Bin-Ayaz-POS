"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { APP_CONFIG } from "@/config/app";
import { DEFAULT_SETTINGS } from "@/mock/settings";

export const useSettingsStore = create(
  persist(
    (set) => ({
      settings: { ...DEFAULT_SETTINGS },
      hydrated: false,
      updateSettings: (patch) =>
        set((state) => ({ settings: { ...state.settings, ...patch } })),
      replaceSettings: (settings) =>
        set({
          settings: { ...DEFAULT_SETTINGS, ...settings },
        }),
      setHydrated: (hydrated) => set({ hydrated }),
    }),
    {
      name: `${APP_CONFIG.storagePrefix}-settings`,
      version: 2,
      skipHydration: true,
      partialize: (state) => ({ settings: state.settings }),
      migrate: () => ({
        settings: { ...DEFAULT_SETTINGS },
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    }
  )
);
