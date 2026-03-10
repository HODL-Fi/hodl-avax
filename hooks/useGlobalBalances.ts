import { useMemo, useEffect } from "react";
import useGetAccountValue from "@/hooks/vault/useGetAccountValue";
import { useGetAllChainBalances } from "@/hooks/wallet/useGetTokenWalletBalance";
import { CHAIN_IDS } from "@/utils/constants/chainIds";
import { mapHexChainIdToDextools, makeDextoolsPriceKey, TokenPriceRequest, MIN_SAFE_TOKEN_SCORE, TOKEN_NOT_FOUND } from "@/utils/prices/dextools";
import { useTokenPrices } from "@/hooks/prices/useTokenPrices";
import { useTokenScoreBatch, TokenScoreRequest } from "@/hooks/prices/useTokenScore";
import { useTokenAllowlist } from "@/stores/useTokenAllowlist";
import { getWethAddressForChain } from "@/utils/constants/wethAddresses";
import { useAccountBalancesStore } from "@/stores/useAccountBalancesStore";
import { normalizeMantleNativeToken, getPriceLookupInfo } from "@/utils/balances/normalizeMantleToken";

// Exposed shape for top-level balances (wallet strip, etc.)
export interface GlobalBalances {
  walletUsd: number;
  loanUsd: number;          // debtValue
  collateralUsd: number;    // collateralValue
  availableToBorrowUsd: number;
}

function normalizeAccountMetric(raw: number | string | undefined): number {
  const n = Number(raw) || 0;
  if (!Number.isFinite(n)) return 0;
  // Account values endpoint always returns values in smallest units (18 decimals)
  // Always normalize by dividing by 1e18
  return n / 1e18;
}

export const useGlobalBalances = () => {
  // 1) Lending account values (collateral / debt / available)
  const chainList = useMemo(() => Object.values(CHAIN_IDS), []);
  const { data: accountValueByChain } = useGetAccountValue(chainList);
  
  // Sum account values across all chains
  const accountValue = useMemo(() => {
    if (!accountValueByChain) return null;
    
    let totalCollateral = 0;
    let totalDebt = 0;
    let totalAvailable = 0;
    
    Object.values(accountValueByChain).forEach((value) => {
      totalCollateral += normalizeAccountMetric(value.collateralValue);
      totalDebt += normalizeAccountMetric(value.debtValue);
      totalAvailable += normalizeAccountMetric(value.availableToBorrow);
    });
    
    return {
      collateralValue: totalCollateral,
      debtValue: totalDebt,
      availableToBorrow: totalAvailable,
    };
  }, [accountValueByChain]);

  // 2) Wallet balances + prices to compute walletUsd
  const { data: balancesByChain } = useGetAllChainBalances(chainList);

  const priceTokens = useMemo(() => {
    if (!balancesByChain) {
      return [];
    }

    const seen = new Set<string>();
    const tokens: TokenPriceRequest[] = [];

    Object.entries(balancesByChain).forEach(([hexChainId, chainBalances]) => {
      chainBalances.forEach((token) => {
        // Normalize Mantle native token
        const normalizedToken = normalizeMantleNativeToken(hexChainId, token);
        
        // Check for special price lookup (MNT uses Ethereum chain)
        const priceLookup = getPriceLookupInfo(hexChainId, token);
        if (priceLookup) {
          const key = makeDextoolsPriceKey(priceLookup.chain, priceLookup.address);
          if (seen.has(key)) {
            return;
          }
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

        tokens.push({ chain: dextoolsChain, address: addr } as TokenPriceRequest);
      });
    });

    return tokens;
  }, [balancesByChain]);

  const { data: tokenPrices } = useTokenPrices(priceTokens);

  // Build score requests for all tokens with contract addresses
  const scoreRequests = useMemo<TokenScoreRequest[]>(() => {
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
        
        const key = `${dextoolsChain}:${addr.toLowerCase()}`;
        if (seen.has(key)) return;
        seen.add(key);
        
        requests.push({
          chain: dextoolsChain,
          address: addr,
        });
      });
    });
    
    return requests;
  }, [balancesByChain]);

  // Fetch scores for all tokens
  const { data: tokenScores } = useTokenScoreBatch(scoreRequests);
  const { isAllowed } = useTokenAllowlist();

  const walletUsd = useMemo(() => {
    if (!balancesByChain || !tokenPrices) return 0;

    let total = 0;

    Object.entries(balancesByChain).forEach(([hexChainId, chainBalances]) => {
      const dextoolsChain = mapHexChainIdToDextools(hexChainId);
      
      chainBalances.forEach((token) => {
        const amount = Number(token.balance) || 0;
        
        // Normalize Mantle native token
        const normalizedToken = normalizeMantleNativeToken(hexChainId, token);
        
        // Filter by token score if available (unless token is in allowlist)
        if (dextoolsChain && tokenScores) {
          const addr = normalizedToken.contractAddress?.toLowerCase();
          // Native tokens (no contract) are always included
          if (addr && addr !== "n/a" && addr !== "0x0000000000000000000000000000000000000001") {
            // Check if token is in allowlist (manually imported)
            if (!isAllowed(dextoolsChain, addr)) {
              const scoreKey = `${dextoolsChain}:${addr}`;
              const score = tokenScores[scoreKey];
              // Exclude tokens that don't exist (404 from DEXTools)
              if (score === TOKEN_NOT_FOUND) {
                return; // Skip this token - doesn't exist on chain
              }
              // If score exists and is below threshold, exclude from balance
              if (score && typeof score === "object" && "total" in score && score.total < MIN_SAFE_TOKEN_SCORE) {
                return; // Skip this token
              }
            }
          }
        }
        
        // Check for special price lookup (MNT uses Ethereum chain)
        const priceLookup = getPriceLookupInfo(hexChainId, token);
        if (priceLookup) {
          const key = makeDextoolsPriceKey(priceLookup.chain, priceLookup.address);
          const p = (tokenPrices as any)[key];
          // Exclude tokens that don't exist (404 from DEXTools price endpoint)
          if (p === TOKEN_NOT_FOUND) {
            return; // Skip this token - doesn't exist on chain
          }
          const price = p?.price ?? 0;
          total += amount * price;
          return;
        }

        if (!dextoolsChain) return;

        let priceAddress = normalizedToken.contractAddress;
        
        // Use WETH address for ETH tokens (native token has no contract or placeholder address)
        const isEthNative = normalizedToken.symbol.toUpperCase() === "ETH" && 
          (!priceAddress || priceAddress === "N/A" || priceAddress === "0x0000000000000000000000000000000000000001");
        
        if (isEthNative) {
          const wethAddr = getWethAddressForChain(hexChainId);
          if (wethAddr) {
            priceAddress = wethAddr;
          } else {
            return; // No WETH address for this chain, skip
          }
        } else if (!priceAddress || priceAddress === "N/A") {
          return; // skip other native / non-contract tokens
        }

        const key = makeDextoolsPriceKey(dextoolsChain, priceAddress);
        const p = (tokenPrices as any)[key];
        // Exclude tokens that don't exist (404 from DEXTools price endpoint)
        if (p === TOKEN_NOT_FOUND) {
          return; // Skip this token - doesn't exist on chain
        }
        const price = p?.price ?? 0;
        total += amount * price;
      });
    });

    return total;
  }, [balancesByChain, tokenPrices, tokenScores, isAllowed]);

  const loanUsd = accountValue?.debtValue ?? 0;
  const collateralUsd = accountValue?.collateralValue ?? 0;
  const availableToBorrowUsd = accountValue?.availableToBorrow ?? 0;

  const data: GlobalBalances = {
    walletUsd,
    loanUsd,
    collateralUsd,
    availableToBorrowUsd,
  };

  // Persist to store
  const { setBalances } = useAccountBalancesStore();
  useEffect(() => {
    if (data) {
      setBalances(data);
    }
  }, [data, setBalances]);

  return { data };
};


