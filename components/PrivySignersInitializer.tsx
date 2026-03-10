"use client";

import { useEffect } from "react";
import { usePrivySigners } from "@/hooks/auth/usePrivySigners";

/**
 * Component to initialize Privy signers hook globally.
 * This ensures the ensureSignersPresent function is available
 * for utility functions that can't use React hooks.
 */
export default function PrivySignersInitializer() {
  const { ensureSignersPresent } = usePrivySigners();

  // The hook already exposes ensureSignersPresent globally in usePrivySigners.ts
  // This component just ensures the hook is mounted so the global function is available
  useEffect(() => {
    // Hook is now mounted, global function should be available
    if (typeof window !== "undefined") {
      const globalFn = (window as any).__ensureSignersPresent;
      if (typeof globalFn === "function") {
        console.log("[PrivySignersInitializer] ensureSignersPresent is now available globally");
      } else {
        console.warn("[PrivySignersInitializer] ensureSignersPresent not found on window object");
      }
    }
  }, [ensureSignersPresent]);

  return null;
}
