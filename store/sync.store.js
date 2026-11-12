"use client";

import { create } from "zustand";

export const useSyncStore = create((set, get) => ({
  online: typeof navigator === "undefined" ? true : navigator.onLine,
  pendingWrites: 0,
  fromCache: false,
  hasPendingWrites: false,
  lastSyncedAt: null,
  bootstrapped: false,

  setOnline: (online) => set({ online }),
  setSource: ({ fromCache, hasPendingWrites }) => {
    const nextFromCache = Boolean(fromCache);
    const nextPending = Boolean(hasPendingWrites);
    const state = get();
    if (state.fromCache === nextFromCache && state.hasPendingWrites === nextPending) return;
    set({
      fromCache: nextFromCache,
      hasPendingWrites: nextPending,
      ...(nextPending ? {} : { lastSyncedAt: new Date().toISOString() }),
    });
  },
  beginWrite: () => {
    const next = get().pendingWrites + 1;
    set({ pendingWrites: next, hasPendingWrites: true });
  },
  endWrite: () => {
    const next = Math.max(0, get().pendingWrites - 1);
    const state = get();
    if (state.pendingWrites === next && state.hasPendingWrites === next > 0) return;
    set({
      pendingWrites: next,
      hasPendingWrites: next > 0,
      lastSyncedAt: new Date().toISOString(),
    });
  },
  setBootstrapped: (bootstrapped) => set({ bootstrapped }),
}));
