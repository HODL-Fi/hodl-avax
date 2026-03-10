import React from "react";
import { useGetAllChainBalances } from "./useGetTokenWalletBalance";
import { CHAIN_IDS } from "@/utils/constants/chainIds";
import { normalizeMantleNativeToken, getPriceLookupInfo } from "@/utils/balances/normalizeMantleToken";
import { mapHexChainIdToDextools, makeDextoolsPriceKey, MIN_SAFE_TOKEN_SCORE, TOKEN_NOT_FOUND, isTokenNotFound } from "@/utils/prices/dextools";
import { useTokenPrices } from "@/hooks/prices/useTokenPrices";
import { useTokenScoreBatch, TokenScoreRequest } from "@/hooks/prices/useTokenScore";
import { useTokenAllowlist } from "@/stores/useTokenAllowlist";
import { getWethAddressForChain } from "@/utils/constants/wethAddresses";
import { useTokenMetadataBatch } from "@/hooks/prices/useTokenMetadata";
import { LOCAL_TOKEN_ICONS } from "@/utils/constants/localTokenIcons";

type ChainKey = "ETH" | "BSC" | "LSK" | "BASE" | "MANTLE" | "TEST";

export interface FilteredWalletAsset {
  symbol: string;
  name: string;
  icon: string;
  contractAddress: string | null;
  balance: number;
  chainId: string;
  chainKey: ChainKey;
}

/**
 * Hook that returns the filtered list of wallet assets for a specific chain,
 * using the exact same filtering logic as the /wallet page.
 * This ensures consistency across /wallet, /wallet/send, and /wallet/swap.
 */
export function useFilteredWalletAssets(chainIdHex: string | null): {
  assets: FilteredWalletAsset[];
  isLoading: boolean;
} {
  const chainList = React.useMemo(() => Object.values(CHAIN_IDS), []);
  const { data: balancesByChain, isLoading: balancesLoading } = useGetAllChainBalances(chainList);

  // Map chain ID to chain key
  const chainIdToKey = React.useMemo(() => {
    const map: Record<string, ChainKey> = {};
    (Object.entries(CHAIN_IDS) as [ChainKey, string | number][]).forEach(([key, chainId]) => {
      const hexId = typeof chainId === "string" ? chainId : `0x${chainId.toString(16)}`;
      map[hexId] = key;
    });
    return map;
  }, []);

  // Build price requests for all tokens (same as wallet page)
  const priceTokens = React.useMemo(() => {
    if (!balancesByChain) return [];

    const seen = new Set<string>();
    const tokens: { chain: ReturnType<typeof mapHexChainIdToDextools>; address: string }[] = [];

    Object.entries(balancesByChain).forEach(([hexChainId, chainBalances]) => {
      chainBalances.forEach((token) => {
        // Normalize Mantle native token
        const normalizedToken = normalizeMantleNativeToken(hexChainId, token);
        
        // Check for special price lookup (MNT uses Ethereum chain)
        const priceLookup = getPriceLookupInfo(hexChainId, token);
        if (priceLookup) {
          const key = makeDextoolsPriceKey(priceLookup.chain, priceLookup.address);
          if (seen.has(key)) return;
          seen.add(key);
          tokens.push({ chain: priceLookup.chain, address: priceLookup.address });
          return;
        }

        const dextoolsChain = mapHexChainIdToDextools(hexChainId);
        if (!dextoolsChain) return;

        let addr = normalizedToken.contractAddress;
        
        // For ETH (native token with no contract or placeholder address), use WETH address for pricing
        const isEthNative = normalizedToken.symbol.toUpperCase() === "ETH" && 
          (!addr || addr === "N/A" || addr === "0x0000000000000000000000000000000000000001");
        
        if (isEthNative) {
          const wethAddr = getWethAddressForChain(hexChainId);
          if (wethAddr) {
            addr = wethAddr;
          } else {
            return; // No WETH address for this chain, skip
          }
        } else if (!addr || addr === "N/A") {
          return; // skip other native / non-contract tokens
        }

        const key = makeDextoolsPriceKey(dextoolsChain, addr);
        if (seen.has(key)) return;
        seen.add(key);

        tokens.push({ chain: dextoolsChain, address: addr });
      });
    });

    return tokens;
  }, [balancesByChain]);

  const { data: tokenPrices, isLoading: pricesLoading } = useTokenPrices(priceTokens as any);

  // Build score requests for all tokens with contract addresses
  const scoreRequests = React.useMemo<TokenScoreRequest[]>(() => {
    if (!balancesByChain) return [];
    
    const seen = new Set<string>();
    const requests: TokenScoreRequest[] = [];
    
    Object.entries(balancesByChain).forEach(([hexChainId, chainBalances]) => {
      const dextoolsChain = mapHexChainIdToDextools(hexChainId);
      if (!dextoolsChain) return;
      
      chainBalances.forEach((token) => {
        const normalizedToken = normalizeMantleNativeToken(hexChainId, token);
        const addr = normalizedToken.contractAddress;
        
        // Only request scores for tokens with contract addresses
        if (!addr || addr === "N/A" || addr === "0x0000000000000000000000000000000000000001") {
          return;
        }
        
        // Ensure address is lowercase for consistent key matching
        const addrLower = addr.toLowerCase();
        const key = `${dextoolsChain}:${addrLower}`;
        if (seen.has(key)) return;
        seen.add(key);
        
        requests.push({
          chain: dextoolsChain,
          address: addrLower, // Use lowercased address
        });
      });
    });
    
    return requests;
  }, [balancesByChain]);

  const { data: tokenScores, isLoading: scoresLoading } = useTokenScoreBatch(scoreRequests);
  const { isAllowed } = useTokenAllowlist();
  
  // Track which tokens we requested scores for
  const requestedScoreKeys = React.useMemo(() => {
    return new Set(scoreRequests.map(req => `${req.chain}:${req.address.toLowerCase()}`));
  }, [scoreRequests]);
  
  // Track which tokens we requested prices for
  const requestedPriceKeys = React.useMemo(() => {
    return new Set(priceTokens.filter(req => req.chain).map(req => makeDextoolsPriceKey(req.chain as any, req.address)));
  }, [priceTokens]);

  // Build metadata requests
  const metadataTokens = React.useMemo(() => {
    if (!balancesByChain) return [];

    const seen = new Set<string>();
    const tokens: { chain: ReturnType<typeof mapHexChainIdToDextools>; address: string }[] = [];

    Object.entries(balancesByChain).forEach(([hexChainId, chainBalances]) => {
      const dextoolsChain = mapHexChainIdToDextools(hexChainId);
      if (!dextoolsChain) return;

      chainBalances.forEach((token) => {
        const normalizedToken = normalizeMantleNativeToken(hexChainId, token);
        const addr = normalizedToken.contractAddress;
        
        if (!addr || addr === "N/A" || addr === "0x0000000000000000000000000000000000000001") {
          return;
        }

        const key = makeDextoolsPriceKey(dextoolsChain, addr);
        if (seen.has(key)) return;
        seen.add(key);

        tokens.push({ chain: dextoolsChain, address: addr });
      });
    });

    return tokens;
  }, [balancesByChain]);

  const { data: tokenMetadata, isLoading: metadataLoading } = useTokenMetadataBatch(metadataTokens as any);

  // Get asset icon helper
  const getAssetIcon = React.useCallback(
    (symbol: string, apiLogo: string | null | undefined, contractAddress: string | null | undefined, dextoolsLogo: string | null | undefined): string => {
      const lower = symbol.toLowerCase();
      
      // Check local icons first (LOCAL_TOKEN_ICONS is an array of strings)
      if (LOCAL_TOKEN_ICONS.includes(lower)) {
        return `/assets/${lower}.svg`;
      }
      
      // Then DEXTools logo
      if (dextoolsLogo) return dextoolsLogo;
      
      // Then API logo
      if (apiLogo) return apiLogo;
      
      // Fallback placeholder
      return "/assets/token-placeholder.svg";
    },
    []
  );

  // Build filtered assets (same logic as wallet page)
  const assets = React.useMemo<FilteredWalletAsset[]>(() => {
    if (!chainIdHex || !balancesByChain) return [];

    const chainBalances = balancesByChain[chainIdHex];
    if (!chainBalances) return [];

    const chainKey = chainIdToKey[chainIdHex];
    if (!chainKey) return [];

    const dextoolsChain = mapHexChainIdToDextools(chainIdHex);
    const filtered: FilteredWalletAsset[] = [];

    chainBalances.forEach((token) => {
      const amount = Number(token.balance);
      if (!Number.isFinite(amount) || amount <= 0) return;

      // Normalize Mantle native token
      const normalizedToken = normalizeMantleNativeToken(chainIdHex, token);
      const addr = normalizedToken.contractAddress?.toLowerCase();
      
      // Native tokens (no contract) are always shown
      const isNative = !addr || addr === "n/a" || addr === "0x0000000000000000000000000000000000000001";
      
      // If we have a contract address, we need to verify it
      if (!isNative && dextoolsChain) {
        // Check if token is in allowlist (manually imported)
        const isAllowedToken = isAllowed(dextoolsChain, addr!);
        
        if (!isAllowedToken) {
          // CRITICAL: For any token with a contract address on a supported chain,
          // we MUST wait for scores to load before showing it.
          // This prevents scam tokens (404 from DEXTools) from showing up.
          if (scoresLoading || !tokenScores) {
            return; // Wait for scores to load - don't show token yet
          }
          
          // Build the score key for this token (must match how we build it in scoreRequests)
          // Format: "chain:address" (address is lowercase)
          const scoreKey = `${dextoolsChain}:${addr}`;
          
          // If this token wasn't requested for scoring, exclude it (can't verify it)
          if (!requestedScoreKeys.has(scoreKey)) {
            return; // Can't verify this token - exclude it for safety
          }
          
          // Check the score result
          const score = tokenScores[scoreKey];
          
          // If token was requested but score is undefined or null, something went wrong - exclude it
          // null can mean the API call failed or the token doesn't exist
          if (score === undefined || score === null) {
            return; // Score not found - exclude for safety
          }
          
          // Exclude tokens that return 404 from DEXTools (scam/fake tokens)
          // Use isTokenNotFound helper to handle Symbol comparison correctly
          if (isTokenNotFound(score)) {
            return; // Skip this token - DEXTools says it doesn't exist (scam token)
          }
          
          // If score exists and is below threshold, filter out
          if (score && typeof score === "object" && "total" in score && score.total < MIN_SAFE_TOKEN_SCORE) {
            return; // Skip this token - score too low
          }
          
          // Also check price results for 404 errors (secondary check)
          // Wait for prices to load if we requested them
          if (requestedPriceKeys.size > 0) {
            if (pricesLoading || !tokenPrices) {
              return; // Wait for prices to load
            }
            
            const priceKey = makeDextoolsPriceKey(dextoolsChain, addr!);
            if (requestedPriceKeys.has(priceKey)) {
              const priceResult = (tokenPrices as any)[priceKey];
              // Exclude tokens that return 404 from price endpoint (scam/fake tokens)
              if (priceResult === TOKEN_NOT_FOUND) {
                return; // Skip this token - DEXTools price says it doesn't exist (scam token)
              }
            }
          }
        }
      }

      // Look up logo from DEXTools metadata if needed
      let dextoolsLogo: string | null = null;
      if (dextoolsChain && normalizedToken.contractAddress && normalizedToken.contractAddress !== "N/A" && tokenMetadata) {
        const metadataKey = makeDextoolsPriceKey(dextoolsChain, normalizedToken.contractAddress);
        const metadata = (tokenMetadata as any)[metadataKey];
        if (metadata?.logo) {
          dextoolsLogo = metadata.logo;
        }
      }

      filtered.push({
        symbol: normalizedToken.symbol,
        name: normalizedToken.name,
        icon: getAssetIcon(normalizedToken.symbol, normalizedToken.logo, normalizedToken.contractAddress, dextoolsLogo),
        contractAddress: normalizedToken.contractAddress ?? null,
        balance: amount,
        chainId: chainIdHex,
        chainKey,
      });
    });

    return filtered.sort((a, b) => a.symbol.localeCompare(b.symbol));
  }, [chainIdHex, balancesByChain, chainIdToKey, tokenPrices, tokenScores, isAllowed, tokenMetadata, getAssetIcon, scoresLoading, pricesLoading, requestedScoreKeys, requestedPriceKeys]);

  const isLoading = balancesLoading || pricesLoading || scoresLoading || metadataLoading;

  return { assets, isLoading };
}
