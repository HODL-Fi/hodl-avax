"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { usePrivySigners } from "@/hooks/auth/usePrivySigners";
import { usePrivy } from "@privy-io/react-auth";
import { useAuthStore } from "@/stores/useAuthStore";
import { queryClientSingleton } from "@/components/AppShell";

const INACTIVITY_LIMIT = 30 * 60 * 1000;

export function useInactivityLogout(isAuthenticated: boolean) {
  const router = useRouter();
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const { logout } = usePrivy();
  const { clear } = useAuthStore();
  const { removeSignersFromAllWallets } = usePrivySigners();

  const handleLogout = async () => {
    try {
      await removeSignersFromAllWallets();
      clear();
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      await logout();
    } catch {}

    queryClientSingleton.clear();

    localStorage.setItem("logout-event", Date.now().toString());

    router.replace("/auth");
  };

  const resetTimer = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = setTimeout(handleLogout, INACTIVITY_LIMIT);
  };

  useEffect(() => {
    if (!isAuthenticated) {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      return;
    }

    const events = [
      "mousemove",
      "mousedown",
      "keydown",
      "scroll",
      "touchstart",
    ];

    events.forEach((event) =>
      window.addEventListener(event, resetTimer)
    );

    const handleStorage = (event: StorageEvent) => {
      if (event.key === "logout-event") {
        router.replace("/auth");
      }
    };

    window.addEventListener("storage", handleStorage);

    resetTimer();

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }

      events.forEach((event) =>
        window.removeEventListener(event, resetTimer)
      );

      window.removeEventListener("storage", handleStorage);
    };
  }, [isAuthenticated]);
}