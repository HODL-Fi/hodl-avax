import { DEXTOOLS_CHAINS, DextoolsChainId } from "./dextoolsChains";
export type { DextoolsChainId };
import { getTokenDecimals } from "@/utils/constants/tokenDecimals";
import {
  getCachedPrice,
  setCachedPrice,
  filterTokensNeedingFetch,
  getCachedPricesForTokens,
} from "./priceCache";
import {
  getCachedScore,
  setCachedScore,
  filterScoresNeedingFetch,
  getCachedScoresForTokens,
} from "./scoreCache";

export interface TokenPriceResult {
  price: number;
  price24h: number;
  variation24h: number;
}

// Special marker for tokens that don't exist (404 from DEXTools)
export const TOKEN_NOT_FOUND = Symbol("TOKEN_NOT_FOUND");
export type TokenNotFound = typeof TOKEN_NOT_FOUND;

export interface TokenPriceRequest {
  chain: DextoolsChainId;
  address: string;
}

const DEXTOOLS_BASE_URL = "https://public-api.dextools.io/trial";

// Rate limiter: 1 request per second, 1 concurrent request
type QueuedRequest<T> = {
  fn: () => Promise<T>;
  resolve: (value: T) => void;
  reject: (error: any) => void;
};

class RateLimiter {
  private queue: QueuedRequest<any>[] = [];
  private processing = false;
  private lastRequestTime = 0;
  private readonly minDelay = 1000; // 1 second between requests

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push({ fn, resolve, reject });
      this.processQueue();
    });
  }

  private async processQueue() {
    if (this.processing || this.queue.length === 0) {
      return;
    }

    this.processing = true;

    while (this.queue.length > 0) {
      const now = Date.now();
      const timeSinceLastRequest = now - this.lastRequestTime;
      
      // Wait if needed to maintain 1 req/sec rate
      if (timeSinceLastRequest < this.minDelay) {
        await new Promise(resolve => setTimeout(resolve, this.minDelay - timeSinceLastRequest));
      }

      const item = this.queue.shift()!;
      this.lastRequestTime = Date.now();

      try {
        const result = await item.fn();
        item.resolve(result);
      } catch (error) {
        item.reject(error);
      }
    }

    this.processing = false;
  }
}

const rateLimiter = new RateLimiter();

const getApiKey = () => {
  const key = process.env.NEXT_PUBLIC_DEXTOOLS_API_KEY;
  if (!key) {
    throw new Error("Missing NEXT_PUBLIC_DEXTOOLS_API_KEY");
  }
  return key;
};

async function fetchTokenPriceInternal(
  { chain, address }: TokenPriceRequest
): Promise<TokenPriceResult | TokenNotFound> {
  const res = await fetch(
    `${DEXTOOLS_BASE_URL}/v2/token/${chain}/${address}/price`,
    {
      headers: {
        "X-API-KEY": getApiKey(),
      },
      // DEXTools is public; avoid sending cookies accidentally
      credentials: "omit",
    }
  );

    // 404 means token doesn't exist in DEXTools - exclude from wallet
    if (res.status === 404) {
      const raw = await res.json().catch(() => ({}));
      // Any 404 response means the token doesn't exist (scam/fake token)
      // Return TOKEN_NOT_FOUND for any 404, regardless of JSON content
      console.warn(`[DEXTools] Token price 404 for ${chain}:${address}. Token doesn't exist.`);
      return TOKEN_NOT_FOUND;
    }

  if (!res.ok) {
    throw new Error(`Dextools price failed: ${res.status} ${res.statusText}`);
  }

  const raw = await res.json();
  const data = raw?.data ?? raw; // handle both { statusCode, data } and plain TokenPrice

  return {
    price: data.price ?? 0,
    price24h: data.price24h ?? 0,
    variation24h: data.variation24h ?? 0,
  };
}

export async function fetchTokenPrice(
  request: TokenPriceRequest
): Promise<TokenPriceResult | TokenNotFound> {
  return rateLimiter.execute(() => fetchTokenPriceInternal(request));
}

export async function fetchTokenPrices(
  tokens: TokenPriceRequest[]
): Promise<Record<string, TokenPriceResult | TokenNotFound>> {
  if (tokens.length === 0) return {};

  // Start with cached prices (valid ones)
  const cachedPrices = getCachedPricesForTokens(tokens);
  const results: Record<string, TokenPriceResult | TokenNotFound> = { ...cachedPrices };

  // Filter to only fetch tokens that need updating
  const tokensToFetch: TokenPriceRequest[] = filterTokensNeedingFetch(tokens);

  if (tokensToFetch.length === 0) {
    // All prices are cached and valid
    return results;
  }

  // Process sequentially to respect rate limits (1 req/sec, 1 concurrent)
  for (const t of tokensToFetch) {
    const key = `${t.chain}:${t.address.toLowerCase()}`;
    try {
      const price = await fetchTokenPrice(t);
      results[key] = price;
      // Only cache valid prices, not TOKEN_NOT_FOUND
      if (price !== TOKEN_NOT_FOUND) {
      setCachedPrice(t.chain, t.address, price);
      }
    } catch (error) {
      // On failure, surface a zeroed price instead of breaking the whole query
      const zeroPrice = { price: 0, price24h: 0, variation24h: 0 };
      results[key] = zeroPrice;
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error("[DEXTools] Price fetch failed:", { key, error: errorMessage });
      // Don't cache failures
    }
  }

  return results;
}

// Helper to build the DEXTools key we use in maps
export const makeDextoolsPriceKey = (chain: DextoolsChainId, address: string) =>
  `${chain}:${address.toLowerCase()}`;

// Helper to map our hex chainId to DEXTools chain id (or undefined if unsupported)
export const mapHexChainIdToDextools = (hexChainId: string): DextoolsChainId | undefined =>
  DEXTOOLS_CHAINS[hexChainId];

// Token metadata from DEXTools (includes logo)
export interface TokenMetadata {
  address: string;
  name: string;
  symbol: string;
  // Some tokens (or trial API responses) may omit logo; keep as empty string in that case.
  logo: string;
  decimals: number;
}

async function fetchTokenMetadataInternal(
  { chain, address }: TokenPriceRequest
): Promise<TokenMetadata | null> {
  try {
    const res = await fetch(
      `${DEXTOOLS_BASE_URL}/v2/token/${chain}/${address}`,
      {
        headers: {
          "X-API-KEY": getApiKey(),
        },
        credentials: "omit",
      }
    );

    if (!res.ok) {
      return null;
    }

    const raw = await res.json();
    const data = raw?.data ?? raw;

    if (!data) {
      return null;
    }

    return {
      address: data.address ?? address,
      name: data.name ?? "",
      symbol: data.symbol ?? "",
      logo: data.logo ?? "",
      decimals: getTokenDecimals(data.decimals, data.symbol, address),
    };
  } catch {
    return null;
  }
}

export async function fetchTokenMetadata(
  request: TokenPriceRequest
): Promise<TokenMetadata | null> {
  return rateLimiter.execute(() => fetchTokenMetadataInternal(request));
}

// Token score from DEXTools (for scam detection)
export interface TokenScore {
  information: number;
  holders: number;
  pool: number;
  transactions: number;
  creation: number;
  total: number;
}

async function fetchTokenScoreInternal(
  { chain, address }: TokenPriceRequest
): Promise<TokenScore | TokenNotFound | null> {
  try {
    const res = await fetch(
      `${DEXTOOLS_BASE_URL}/v2/token/${chain}/${address}/score`,
      {
        headers: {
          "X-API-KEY": getApiKey(),
        },
        credentials: "omit",
      }
    );

    // 404 means token doesn't exist in DEXTools - exclude from wallet
    if (res.status === 404) {
      const raw = await res.json().catch(() => ({}));
      // Any 404 response means the token doesn't exist (scam/fake token)
      // Return TOKEN_NOT_FOUND for any 404, regardless of JSON content
      console.warn(`[DEXTools] Token score 404 for ${chain}:${address}. Token doesn't exist.`);
      return TOKEN_NOT_FOUND;
    }

    if (!res.ok) {
      return null; // Other errors - unknown status
    }

    const raw = await res.json();
    const data = raw?.data?.dextScore;

    if (!data) {
      return null;
    }

    return {
      information: data.information ?? 0,
      holders: data.holders ?? 0,
      pool: data.pool ?? 0,
      transactions: data.transactions ?? 0,
      creation: data.creation ?? 0,
      total: data.total ?? 0,
    };
  } catch {
    return null;
  }
}

export async function fetchTokenScore(
  request: TokenPriceRequest
): Promise<TokenScore | TokenNotFound | null> {
  // Check cache first (24 hour TTL)
  const cached = getCachedScore(request.chain, request.address);
  if (cached) {
    return cached;
  }
  
  // Fetch and cache
  const score = await rateLimiter.execute(() => fetchTokenScoreInternal(request));
  // Only cache valid scores, not TOKEN_NOT_FOUND
  if (score && score !== TOKEN_NOT_FOUND) {
    setCachedScore(request.chain, request.address, score);
  }
  return score;
}

/**
 * Fetch scores for multiple tokens, using cache where available
 */
export async function fetchTokenScores(
  tokens: TokenPriceRequest[]
): Promise<Record<string, TokenScore | TokenNotFound | null>> {
  if (tokens.length === 0) return {};

  // Start with cached scores
  const cachedScores = getCachedScoresForTokens(tokens);
  const results: Record<string, TokenScore | TokenNotFound | null> = {};
  
  // Copy cached scores to results
  Object.entries(cachedScores).forEach(([key, score]) => {
    results[key] = score;
  });

  // Filter to only fetch tokens that need updating
  const tokensToFetch = filterScoresNeedingFetch(tokens);

  if (tokensToFetch.length === 0) {
    return results;
  }

  // Fetch missing scores sequentially (rate limited)
  for (const t of tokensToFetch) {
    const key = `${t.chain}:${t.address.toLowerCase()}`;
    try {
      const score = await fetchTokenScore(t);
      results[key] = score;
    } catch {
      results[key] = null;
    }
  }

  return results;
}

// Minimum score threshold to consider a token legitimate
export const MIN_SAFE_TOKEN_SCORE = 50;

/**
 * Check if a token result indicates the token was not found (404)
 */
export function isTokenNotFound(
  result: TokenPriceResult | TokenScore | TokenNotFound | null | undefined
): result is TokenNotFound {
  return result === TOKEN_NOT_FOUND;
}

/**
 * Check if a token is likely safe based on DEXTools score
 * Returns true if score >= threshold, false if below or couldn't fetch
 */
export async function isTokenSafe(
  request: TokenPriceRequest,
  minScore: number = MIN_SAFE_TOKEN_SCORE
): Promise<boolean> {
  const score = await fetchTokenScore(request);
  if (!score || isTokenNotFound(score)) return false; // Couldn't verify or not found, treat as unsafe
  return score.total >= minScore;
}


