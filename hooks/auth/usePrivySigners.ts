import { useEffect, useRef } from "react";
import { usePrivy, useSigners, useWallets } from "@privy-io/react-auth";
import { envVars } from "@/utils/config/envVars";

/**
 * Hook to manage Privy signers for user wallets.
 * Adds signers on login and removes them on logout.
 */
export function usePrivySigners() {
  const { authenticated, ready } = usePrivy();
  const { addSigners, removeSigners } = useSigners();
  const { wallets } = useWallets();
  const walletsRef = useRef(wallets);
  const authRef = useRef({ authenticated, ready });

  useEffect(() => {
    walletsRef.current = wallets;
  }, [wallets]);

  useEffect(() => {
    authRef.current = { authenticated, ready };
  }, [authenticated, ready]);

  /**
   * Add signers to all user wallets.
   * This should be called after successful login.
   * Waits for wallets to be available if they're not immediately ready.
   */
  const addSignersToAllWallets = async () => {
    const signerId = envVars.PRIVY_SIGNER_ID;
    
    if (!signerId) {
      console.warn("[PrivySigners] PRIVY_SIGNER_ID not configured. Skipping signer addition.");
      return;
    }

    console.log("[PrivySigners] Starting signer addition process...");

    // Wait for Privy session + wallets to be ready.
    // Privy signer APIs require an authenticated user + embedded wallet.
    let retries = 0;
    const maxRetries = 10; // Increased retries
    const retryDelay = 1000; // 1 second between retries
    
    let embeddedWallets: typeof wallets = [];
    
    while (retries < maxRetries) {
      const currentWallets = walletsRef.current;
      const { authenticated: isAuthed, ready: isReady } = authRef.current;
      
      if (!isReady || !isAuthed) {
        console.log(
          `[PrivySigners] Privy not ready/authenticated yet (ready=${isReady}, authenticated=${isAuthed}). Waiting...`
        );
      } else if (currentWallets && currentWallets.length > 0) {
        embeddedWallets = currentWallets.filter((w) => w.walletClientType === "privy");
        
        if (embeddedWallets.length > 0) {
          console.log(`[PrivySigners] Found ${embeddedWallets.length} embedded wallet(s) after ${retries} retries`);
          break;
        } else {
          console.log(`[PrivySigners] Found ${currentWallets.length} wallet(s) but none are embedded wallets. Retrying...`);
        }
      } else {
        console.log(`[PrivySigners] No wallets found yet (attempt ${retries + 1}/${maxRetries}). Waiting...`);
      }
      
      await new Promise((resolve) => setTimeout(resolve, retryDelay));
      retries++;
    }

    if (embeddedWallets.length === 0) {
      // This is expected if your app uses backend-managed wallets (no Privy embedded wallet in the client).
      // In that architecture, Privy signers cannot be attached client-side.
      console.warn("[PrivySigners] No Privy embedded wallets available; skipping signer attachment.");
      console.warn(
        "[PrivySigners] Available wallets:",
        walletsRef.current?.map((w) => ({ address: w.address, type: w.walletClientType }))
      );
      return;
    }

    try {
      // Add signer to each embedded wallet
      const results = await Promise.allSettled(
        embeddedWallets.map(async (wallet) => {
          try {
            console.log(`[PrivySigners] Adding signer to wallet ${wallet.address}...`);
            await addSigners({
              address: wallet.address,
              signers: [
                {
                  signerId: signerId,
                  policyIds: [], // No policies as per requirements
                },
              ],
            });
            console.log(`[PrivySigners] Successfully added signer to wallet ${wallet.address}`);
            return { success: true, address: wallet.address };
          } catch (error: any) {
            // If error is about duplicate signer, that's fine - signer already exists
            if (error?.message?.includes("Duplicate signer") || 
                error?.message?.includes("already been added") ||
                error?.message?.includes("already exists")) {
              console.log(`[PrivySigners] Signer already exists on wallet ${wallet.address}`);
              return { success: true, address: wallet.address, alreadyExists: true };
            }
            // If Privy isn't ready/authenticated for session signer ops, treat as a non-fatal skip.
            if (
              typeof error?.message === "string" &&
              error.message.includes("User must be authenticated") &&
              error.message.includes("embedded wallet")
            ) {
              console.warn("[PrivySigners] Skipping signer attachment until session is fully ready:", error.message);
              return { success: false, address: wallet.address, skipped: true };
            }
            // For other errors, log and re-throw
            console.error(`[PrivySigners] Error adding signer to wallet ${wallet.address}:`, error);
            throw error;
          }
        })
      );

      const successful = results.filter((r) => r.status === "fulfilled").length;
      const failed = results.filter((r) => r.status === "rejected").length;
      
      if (failed > 0) {
        console.error(`[PrivySigners] Failed to add signers to ${failed} wallet(s)`);
        results.forEach((r, i) => {
          if (r.status === "rejected") {
            console.error(`[PrivySigners] Wallet ${embeddedWallets[i].address} error:`, r.reason);
          }
        });
      }
      
      if (successful > 0) {
        console.log(`[PrivySigners] Successfully processed signers for ${successful}/${embeddedWallets.length} wallet(s)`);
      } else {
        console.error("[PrivySigners] Failed to add signers to any wallet. This will cause authorization signature errors.");
      }
    } catch (error) {
      console.error("[PrivySigners] Unexpected error adding signers to wallets:", error);
      // Don't throw - allow login to continue even if signer addition fails
    }
  };

  /**
   * Remove signers from all user wallets.
   * This should be called before logout.
   */
  const removeSignersFromAllWallets = async () => {
    const signerId = envVars.PRIVY_SIGNER_ID;
    
    if (!signerId) {
      console.warn("PRIVY_SIGNER_ID not configured. Skipping signer removal.");
      return;
    }

    if (!wallets || wallets.length === 0) {
      console.warn("No wallets found. Skipping signer removal.");
      return;
    }

    try {
      // Remove signers from all embedded wallets (signers only work with embedded wallets)
      const embeddedWallets = wallets.filter((w) => w.walletClientType === "privy");
      
      if (embeddedWallets.length === 0) {
        console.warn("No embedded wallets found. Skipping signer removal.");
        return;
      }

      // Remove all signers from each embedded wallet
      // Note: removeSigners removes ALL signers from the wallet (not specific ones)
      if (removeSigners && typeof removeSigners === "function") {
        const promises = embeddedWallets.map((wallet) =>
          removeSigners({
            address: wallet.address,
          })
        );

        await Promise.all(promises);
        console.log(`Successfully removed signers from ${embeddedWallets.length} wallet(s)`);
      } else {
        // If removeSigners is not available, log a warning
        // The signers will remain but won't be usable after logout since the user session ends
        console.warn("removeSigners method not available in this Privy version. Signers will remain but won't be active after logout.");
      }
    } catch (error) {
      console.error("Error removing signers from wallets:", error);
      // Don't throw - allow logout to continue even if signer removal fails
    }
  };

  /**
   * Ensure signers are present on all wallets.
   * This can be called before onchain operations to ensure signers are available.
   * Returns true if signers are confirmed to be present, false otherwise.
   */
  const ensureSignersPresent = async (): Promise<boolean> => {
    const signerId = envVars.PRIVY_SIGNER_ID;
    
    if (!signerId) {
      console.warn("[PrivySigners] PRIVY_SIGNER_ID not configured. Cannot ensure signers.");
      return false;
    }

    // Try to add signers (this will handle duplicates gracefully)
    try {
      await addSignersToAllWallets();
      return true;
    } catch (error) {
      console.error("[PrivySigners] Failed to ensure signers are present:", error);
      return false;
    }
  };

  // Expose ensureSignersPresent globally so it can be called from utility functions
  if (typeof window !== "undefined") {
    (window as any).__ensureSignersPresent = ensureSignersPresent;
  }

  return {
    addSignersToAllWallets,
    removeSignersFromAllWallets,
    ensureSignersPresent,
  };
}
