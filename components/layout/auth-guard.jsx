"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth.store";
import { ROUTES } from "@/constants/routes";

export function AuthGuard({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const hydrated = useAuthStore((s) => s.hydrated);

  useEffect(() => {
    if (!hydrated) return;
    if (!user && pathname !== ROUTES.login) {
      router.replace(ROUTES.login);
    }
    if (user && pathname === ROUTES.login) {
      router.replace(ROUTES.dashboard);
    }
  }, [hydrated, user, pathname, router]);

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#070707] text-[#f7f3ea]">
        <div className="text-center">
          <div className="mx-auto h-1 w-24 overflow-hidden rounded-full bg-white/10">
            <div className="h-full w-1/2 animate-pulse bg-brand" />
          </div>
          <p className="mt-4 font-display tracking-[0.28em] text-sm">BIN AYAZ</p>
        </div>
      </div>
    );
  }

  return children;
}
