"use client";
import React, { useEffect } from "react";
import { usePathname } from "next/navigation";
import BottomNav from "@/components/BottomNav";
import sdk from "@farcaster/miniapp-sdk";
import { PrivyAuthProvider } from "@/contexts/PrivyProvider";
import { usePrivyTokenSync } from "@/hooks/auth/usePrivyTokenSync";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import PrivySignersInitializer from "@/components/PrivySignersInitializer";
import { useAuthStore } from "@/stores/useAuthStore";
import { useInactivityLogout } from "@/utils/useInactivityLogout";

// Wrapper component to sync Privy token (must be inside PrivyAuthProvider)
function PrivyTokenSyncWrapper({ children }: { children: React.ReactNode }) {
  usePrivyTokenSync();
  return <>{children}</>;
}

// Create QueryClient at module level - MUST be created before any React Query hooks run
// This ensures it exists before React Query's internal code tries to access refs
export const queryClientSingleton = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

// Queries that should NEVER be persisted across reloads because they are live/account-sensitive.
// If persisted + long staleTime, a "hard reload" will just rehydrate cache and skip network calls.
const NON_PERSISTED_QUERY_KEYS = new Set<string>([
  "wallet_balance",
  "tx_history",
  "collateral_positions",
  "health_factors",
  "account_value",
  "active_loan_positions",
]);

export default function AppShell({ children }: { children: React.ReactNode }) {

  const userId = useAuthStore((state) => state.userId);
  
  const isAuthenticated = !!userId;

  useInactivityLogout(isAuthenticated);

  // Use the module-level singleton - always available
  const queryClient = queryClientSingleton;
  const persister = React.useMemo(() => {
    // localStorage is only available in the browser; AppShell is a client component,
    // but this keeps it safe for any weird edge execution.
    if (typeof window === "undefined") return null;
    return createSyncStoragePersister({ storage: window.localStorage });
  }, []);
  
  const pathname = usePathname();
  const inTx = pathname?.startsWith("/home/transactions");
  const inWalletSub = pathname?.startsWith("/wallet/") && pathname !== "/wallet";
  const inOnboarding = pathname?.startsWith("/onboarding");
  const inAuth = pathname?.startsWith("/auth");
  const inPublicTerms = pathname?.startsWith("/terms");
  const hideBottomNav = Boolean(inTx || inWalletSub || inOnboarding || inAuth || inPublicTerms);
  const pb = hideBottomNav
    ? "pb-[calc(max(env(safe-area-inset-bottom,0px),16px)+0px)]"
    : "pb-[calc(max(env(safe-area-inset-bottom,0px),16px)+64px)]";

  useEffect(() => {
    sdk.actions.ready();
  }, []);

  return (
    <div>
      {persister ? (
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={{
            persister,
            // Keep cache across reloads, but don't resurrect ancient wallet data forever
            maxAge: 1000 * 60 * 60 * 6, // 6 hours
            buster: process.env.NEXT_PUBLIC_APP_VERSION ?? "v1",
            dehydrateOptions: {
              shouldDehydrateQuery: (query) => {
                const key0 = query.queryKey?.[0];
                if (typeof key0 === "string" && NON_PERSISTED_QUERY_KEYS.has(key0)) return false;
                // Only persist successful queries to avoid resurrecting errors/loading states
                return query.state.status === "success";
              },
            },
          }}
        >
          <GoogleOAuthProvider clientId={process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID!}>
            <PrivyAuthProvider>
              <PrivyTokenSyncWrapper>
                <PrivySignersInitializer />
                <div className={`mx-auto w-full max-w-[560px] min-h-dvh pt-[max(env(safe-area-inset-top),0px)] ${pb}`}>
                  {children}
                  {hideBottomNav ? null : <BottomNav />}
                </div>
                {process.env.NODE_ENV === "development" && <ReactQueryDevtools initialIsOpen={false} />}
              </PrivyTokenSyncWrapper>
            </PrivyAuthProvider>
          </GoogleOAuthProvider>
        </PersistQueryClientProvider>
      ) : (
        <QueryClientProvider client={queryClient}>
          <GoogleOAuthProvider clientId={process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID!}>
            <PrivyAuthProvider>
              <PrivyTokenSyncWrapper>
                <PrivySignersInitializer />
                <div className={`mx-auto w-full max-w-[560px] min-h-dvh pt-[max(env(safe-area-inset-top),0px)] ${pb}`}>
                  {children}
                  {hideBottomNav ? null : <BottomNav />}
                </div>
                {process.env.NODE_ENV === "development" && <ReactQueryDevtools initialIsOpen={false} />}
              </PrivyTokenSyncWrapper>
            </PrivyAuthProvider>
          </GoogleOAuthProvider>
        </QueryClientProvider>
      )}
    </div>
  );
}


