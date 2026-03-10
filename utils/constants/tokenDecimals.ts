import { CNGN_BASE_ADDRESS, CNGN_ADDRESSES, CNGN_DECIMALS } from "./cngn";

/**
 * Special address used to represent Ether (ETH) in transaction history
 */
export const ETHER_ADDRESS = "0x0000000000000000000000000000000000000001";

/**
 * Known token addresses with their metadata (decimals and symbol)
 * Used as fallback when DEXTools API doesn't return data
 */
export const KNOWN_TOKENS: Record<string, { decimals: number; symbol: string }> = {
  // USDC addresses (6 decimals)
  "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913": { decimals: 6, symbol: "USDC" }, // Base
  "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48": { decimals: 6, symbol: "USDC" }, // Ethereum
  "0xaf88d065e77c8cc2239327c5edb3a432268e5831": { decimals: 6, symbol: "USDC" }, // Arbitrum
  "0x0b2c639c533813f4aa9d7837caf62653d097ff85": { decimals: 6, symbol: "USDC" }, // Optimism
  "0x3c499c542cef5e3811e1192ce70d8cc03d5c3359": { decimals: 6, symbol: "USDC" }, // Polygon
  "0x09bc4e0d864854c6afb6eb9a9cdf58ac190d0df9": { decimals: 6, symbol: "USDC" }, // Mantle
  
  // USDT addresses (6 decimals)  
  "0xdac17f958d2ee523a2206206994597c13d831ec7": { decimals: 6, symbol: "USDT" }, // Ethereum
  "0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9": { decimals: 6, symbol: "USDT" }, // Arbitrum
  "0x94b008aa00579c1307b0ef2c499ad98a8ce58e58": { decimals: 6, symbol: "USDT" }, // Optimism
  "0xc2132d05d31c914a87c6611c10748aeb04b58e8f": { decimals: 6, symbol: "USDT" }, // Polygon
  "0x201eba5cc46d216ce6dc03f6a759e8e766e956ae": { decimals: 6, symbol: "USDT" }, // Mantle
  
  // DAI addresses (18 decimals)
  "0x6b175474e89094c44da98b954eedeac495271d0f": { decimals: 18, symbol: "DAI" }, // Ethereum
  "0x50c5725949a6f0c72e6c4a641f24049a917db0cb": { decimals: 18, symbol: "DAI" }, // Base
  "0xda10009cbd5d07dd0cecc66161fc93d7c9000da1": { decimals: 18, symbol: "DAI" }, // Arbitrum & Optimism
  
  // WETH addresses (18 decimals)
  "0x4200000000000000000000000000000000000006": { decimals: 18, symbol: "WETH" }, // Base, Optimism
  "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2": { decimals: 18, symbol: "WETH" }, // Ethereum
  "0x82af49447d8a07e3bd95bd0d56f35241523fbab1": { decimals: 18, symbol: "WETH" }, // Arbitrum
  "0xdeaddeaddeaddeaddeaddeaddeaddeaddead1111": { decimals: 18, symbol: "WETH" }, // Mantle (WMNT technically)
  
  // WMNT (Wrapped Mantle) - 18 decimals
  "0x78c1b0c915c4faa5fffa6cabf0219da63d7f4cb8": { decimals: 18, symbol: "WMNT" }, // Mantle
  
  // LINK (Chainlink) - 18 decimals
  "0x88fb150bdc53a65fe94dea0c9ba0a6daf8c6e196": { decimals: 18, symbol: "LINK" }, // Base
  "0x514910771af9ca656af840dff83e8264ecf986ca": { decimals: 18, symbol: "LINK" }, // Ethereum
  "0xf97f4df75117a78c1a5a0dbb814af92458539fb4": { decimals: 18, symbol: "LINK" }, // Arbitrum
  "0x350a791bfc2c21f9ed5d10980dad2e2638ffa7f6": { decimals: 18, symbol: "LINK" }, // Optimism
};

/**
 * Get known token decimals for tokens where the API doesn't provide decimals.
 * Returns null if the token is not in the known list.
 */
export function getKnownTokenDecimals(symbol: string | null | undefined): number | null {
  if (!symbol) return null;
  
  const symUpper = symbol.toUpperCase();
  
  // Ether has 18 decimals
  if (symUpper === "ETH" || symUpper === "ETHER" || symUpper === "MNT") {
    return 18;
  }
  
  // Stablecoins typically have 6 decimals
  if (symUpper === "USDT" || symUpper === "USDC" || symUpper === "CNGN") {
    return 6;
  }
  
  // DAI and LINK have 18 decimals
  if (symUpper === "DAI" || symUpper === "LINK") {
    return 18;
  }
  
  return null;
}

/**
 * Get known token decimals by address (for tokens identified by contract address).
 * Returns null if the address is not in the known list.
 */
export function getKnownTokenDecimalsByAddress(address: string | null | undefined): number | null {
  if (!address) return null;
  
  const addrLower = String(address).trim().toLowerCase();
  const normalizedAddr = addrLower.startsWith('0x') ? addrLower : `0x${addrLower}`;
  
  // Ether has a special address
  const etherAddr = ETHER_ADDRESS.toLowerCase();
  if (normalizedAddr === etherAddr) {
    return 18; // ETH has 18 decimals
  }
  
  // cNGN has known addresses on multiple chains
  if (CNGN_ADDRESSES.includes(normalizedAddr)) {
    return CNGN_DECIMALS; // 6
  }
  
  // Check known tokens map
  const knownToken = KNOWN_TOKENS[normalizedAddr];
  if (knownToken) {
    return knownToken.decimals;
  }
  
  return null;
}

/**
 * Get known token symbol by address
 * Returns null if the address is not in the known list.
 */
export function getKnownTokenSymbol(address: string | null | undefined): string | null {
  if (!address) return null;
  
  const addrLower = String(address).trim().toLowerCase();
  const normalizedAddr = addrLower.startsWith('0x') ? addrLower : `0x${addrLower}`;
  
  // Ether special address
  const etherAddr = ETHER_ADDRESS.toLowerCase();
  if (normalizedAddr === etherAddr) {
    return "ETH"; // Will be overridden to MNT for Mantle chain in parseTransaction
  }
  
  // cNGN addresses
  if (CNGN_ADDRESSES.includes(normalizedAddr)) {
    return "CNGN";
  }
  
  // Check known tokens map
  const knownToken = KNOWN_TOKENS[normalizedAddr];
  if (knownToken) {
    return knownToken.symbol;
  }
  
  return null;
}

/**
 * Get token decimals with fallback chain:
 * 1. API-provided decimals
 * 2. Known token decimals by symbol
 * 3. Known token decimals by address
 * 4. Default fallback (18)
 */
export function getTokenDecimals(
  apiDecimals: number | null | undefined,
  symbol?: string | null | undefined,
  address?: string | null | undefined,
  defaultDecimals: number = 18
): number {
  // Use API decimals if provided
  if (apiDecimals != null && Number.isFinite(apiDecimals) && apiDecimals > 0) {
    return apiDecimals;
  }
  
  // Try known token decimals by symbol
  const knownBySymbol = getKnownTokenDecimals(symbol);
  if (knownBySymbol != null) {
    return knownBySymbol;
  }
  
  // Try known token decimals by address
  const knownByAddress = getKnownTokenDecimalsByAddress(address);
  if (knownByAddress != null) {
    return knownByAddress;
  }
  
  // Default fallback
  return defaultDecimals;
}

