import { CHAIN_IDS } from "@/utils/constants/chainIds";

// DEXTools chain identifiers (spec uses strings like "ether" for Ethereum)
export type DextoolsChainId = "ether" | "bsc" | "base" | "avalanche";

// Map our hex chainIds (from CHAIN_IDS) to DEXTools chain ids
export const DEXTOOLS_CHAINS: Record<string, DextoolsChainId> = {
  "0x18": "base", // Test Chain
  [CHAIN_IDS.BASE]: "base",
  [CHAIN_IDS.AVAX]: "avalanche",
  // [CHAIN_IDS.ETH]: "ether",
  // [CHAIN_IDS.BSC]: "bsc",
};


