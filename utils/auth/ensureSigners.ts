/**
 * Standalone utility to ensure Privy signers are present.
 * This can be called from anywhere (not just React components/hooks).
 * 
 * Note: This function must be called from a client-side context (browser).
 */
export async function ensureSignersPresent(): Promise<boolean> {
  if (typeof window === "undefined") {
    console.warn("[ensureSigners] Cannot ensure signers on server side");
    return false;
  }

  // Dynamically import the hook to avoid SSR issues
  try {
    const { usePrivySigners } = await import("@/hooks/auth/usePrivySigners");
    
    // We can't call hooks directly from a utility function.
    // Instead, we'll need to use Privy's client-side API directly.
    // For now, let's create a simpler approach that can be called from components.
    
    // Actually, the best approach is to have the calling code pass ensureSignersPresent
    // from the hook. But for utility functions, we need a different approach.
    
    // Let's use a global function that gets set by the hook
    const globalEnsureSigners = (window as any).__ensureSignersPresent;
    if (typeof globalEnsureSigners === "function") {
      return await globalEnsureSigners();
    }
    
    console.warn("[ensureSigners] ensureSignersPresent function not available. Make sure usePrivySigners is initialized.");
    return false;
  } catch (error) {
    console.error("[ensureSigners] Error ensuring signers:", error);
    return false;
  }
}
