import { useQuery } from "@tanstack/react-query";
import { fetchTokenScore, fetchTokenScores, TokenScore, DextoolsChainId, MIN_SAFE_TOKEN_SCORE, TokenNotFound, isTokenNotFound } from "@/utils/prices/dextools";

export interface TokenScoreRequest {
  chain: DextoolsChainId;
  address: string;
}

/**
 * Fetch DEXTools score for a single token
 */
export function useTokenScore(request: TokenScoreRequest | null) {
  return useQuery({
    queryKey: ["token_score", request?.chain, request?.address],
    queryFn: async () => {
      if (!request) return null;
      return fetchTokenScore(request);
    },
    enabled: !!request?.chain && !!request?.address,
    staleTime: 5 * 60 * 1000, // 5 minutes - scores don't change often
    gcTime: 30 * 60 * 1000, // Keep in cache for 30 minutes
  });
}

/**
 * Check if a token meets minimum safety threshold
 */
export function useIsTokenSafe(
  request: TokenScoreRequest | null,
  minScore: number = MIN_SAFE_TOKEN_SCORE
) {
  const { data: score, isLoading, error } = useTokenScore(request);
  
  return {
    isSafe: (score && !isTokenNotFound(score)) ? score.total >= minScore : null,
    score: (score && !isTokenNotFound(score)) ? score.total : null,
    fullScore: score,
    isLoading,
    error,
  };
}

/**
 * Fetch DEXTools scores for multiple tokens
 * Uses aggressive localStorage caching (24 hours)
 * Only fetches scores not already in cache
 */
export function useTokenScoreBatch(requests: TokenScoreRequest[]) {
  return useQuery({
    queryKey: ["token_scores_batch", requests.map(r => `${r.chain}:${r.address}`).join(",")],
    queryFn: async () => {
      // This uses cache internally and only fetches missing scores
      // Cache is checked in fetchTokenScores, so API is only called for uncached tokens
      return fetchTokenScores(requests);
    },
    enabled: requests.length > 0,
    // Short staleTime so React Query always runs queryFn
    // But queryFn uses localStorage cache (24h) so API calls are minimized
    staleTime: 0,
    gcTime: 5 * 60 * 1000, // Keep in React Query cache for 5 min
  });
}

/**
 * Filter tokens by DEXTools score
 * Returns tokens with score >= minScore, or tokens that couldn't be scored (native tokens)
 */
export function filterSafeTokens<T extends { contractAddress?: string | null }>(
  tokens: T[],
  scores: Record<string, TokenScore | null> | undefined,
  minScore: number = MIN_SAFE_TOKEN_SCORE
): T[] {
  if (!scores) return tokens; // No scores yet, show all
  
  return tokens.filter(token => {
    const addr = token.contractAddress?.toLowerCase();
    // Native tokens (no contract) are always shown
    if (!addr || addr === "n/a" || addr === "0x0000000000000000000000000000000000000001") {
      return true;
    }
    
    // Find score by address (scores are keyed by chain:address)
    const scoreEntry = Object.entries(scores).find(([key]) => 
      key.toLowerCase().includes(addr)
    );
    
    if (!scoreEntry || !scoreEntry[1]) {
      // Couldn't fetch score - show with caution (could also hide)
      return true;
    }
    
    return scoreEntry[1].total >= minScore;
  });
}
