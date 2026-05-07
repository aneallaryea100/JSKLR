"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useRefreshTokenMutation } from "@/store/api/authApi";
import { setCredentials, logout } from "@/store/slices/authSlice";
import { useAppDispatch } from "@/hooks/useAppDispatch";

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const [initialized, setInitialized] = useState(false);
  const [refreshToken] = useRefreshTokenMutation();

  useEffect(() => {
    let cancelled = false;

    async function rehydrate() {
      try {
        const result = await refreshToken().unwrap();
        if (!cancelled) {
          dispatch(setCredentials({ user: result.user, accessToken: result.accessToken }));
          setInitialized(true);
        }
      } catch {
        if (!cancelled) {
          dispatch(logout());
          router.replace("/login");
        }
      }
    }

    rehydrate();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!initialized) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-purple-600 border-t-transparent" />
          <p className="text-sm text-slate-500">Loading session…</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
