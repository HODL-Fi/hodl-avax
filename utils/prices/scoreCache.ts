import { TokenScore, TokenPriceRequest } from "./dextools";
import { DextoolsChainId } from "./dextoolsChains";

const CACHE_KEY = "dextools_score_cache";
const CACHE_DURATION_MS = 24 * 60 * 60 * 1000; // 24 hours - scores rarely change

interface CachedScore {
  score: TokenScore;
  timestamp: number;
}

interface ScoreCache {
  [key: string]: CachedScore;
}

function makeScoreKey(chain: DextoolsChainId | string, address: string): string {
  return `${chain}:${address.toLowerCase()}`;
}

/**
 * Get cached scores from localStorage
 */
function getCache(): ScoreCache {
  if (typeof window === "undefined") return {};
  
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (!cached) return {};
    return JSON.parse(cached) as ScoreCache;
  } catch {
    return {};
  }
}

/**
 * Save scores to localStorage cache
 */
function setCache(cache: ScoreCache): void {
  if (typeof window === "undefined") return;
  
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore localStorage errors (quota exceeded, etc.)
  }
}

/**
 * Check if a cached score is still valid (within 24 hours)
 */
function isCacheValid(cached: CachedScore): boolean {
  const now = Date.now();
  return (now - cached.timestamp) < CACHE_DURATION_MS;
}

/**
 * Get cached score for a token if it exists and is still valid
 */
export function getCachedScore(
  chain: DextoolsChainId | string,
  address: string
): TokenScore | null {
  const key = makeScoreKey(chain, address);
  const cache = getCache();
  const cached = cache[key];
  
  if (!cached) return null;
  if (!isCacheValid(cached)) return null;
  
  return cached.score;
}

/**
 * Cache a score for a token
 */
export function setCachedScore(
  chain: DextoolsChainId | string,
  address: string,
  score: TokenScore
): void {
  const key = makeScoreKey(chain, address);
  const cache = getCache();
  
  cache[key] = {
    score,
    timestamp: Date.now(),
  };
  
  setCache(cache);
}

/**
 * Get all cached scores for given tokens (only valid ones)
 */
export function getCachedScoresForTokens(
  tokens: TokenPriceRequest[]
): Record<string, TokenScore> {
  const result: Record<string, TokenScore> = {};
  
  tokens.forEach((token) => {
    const key = makeScoreKey(token.chain, token.address);
    const cached = getCachedScore(token.chain, token.address);
    if (cached) {
      result[key] = cached;
    }
  });
  
  return result;
}

/**
 * Filter tokens to only return those that need fetching (missing or stale)
 */
export function filterScoresNeedingFetch(
  tokens: TokenPriceRequest[]
): TokenPriceRequest[] {
  return tokens.filter((token) => {
    const cached = getCachedScore(token.chain, token.address);
    return cached === null; // Only fetch if not cached or stale
  });
}

/**
 * Clean up expired entries from cache (call periodically)
 */
export function cleanupExpiredScores(): void {
  const cache = getCache();
  const now = Date.now();
  let changed = false;
  
  Object.keys(cache).forEach((key) => {
    if ((now - cache[key].timestamp) >= CACHE_DURATION_MS) {
      delete cache[key];
      changed = true;
    }
  });
  
  if (changed) {
    setCache(cache);
  }
}
