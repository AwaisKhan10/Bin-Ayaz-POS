"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { APP_CONFIG } from "@/config/app";

export const useAuthStore = create(
  persist(
    (set) => ({
      user: null,
      remember: true,
      hydrated: false,
      setSession: (user, remember = true) => set({ user, remember }),
      clearSession: () => set({ user: null }),
      updateUser: (patch) =>
        set((state) => ({
          user: state.user ? { ...state.user, ...patch } : null,
        })),
      setHydrated: (hydrated) => set({ hydrated }),
    }),
    {
      name: `${APP_CONFIG.storagePrefix}-auth`,
      skipHydration: true,
      partialize: (state) => ({
        user: state.remember ? state.user : null,
        remember: state.remember,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    }
  )
);
