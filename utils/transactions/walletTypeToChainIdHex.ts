/**
 * Backend tx history uses `walletType` strings like "base-mainnet".
 * Most of our pricing/metadata helpers expect a hex chain id like "0x2105".
 */
export function walletTypeToChainIdHex(walletType: string | null | undefined): string | null {
  if (!walletType) return null;
  const s = String(walletType).trim();
  if (!s) return null;

  // Already a hex chain id
  if (/^0x[0-9a-fA-F]+$/.test(s)) return s.toLowerCase();

  const lower = s.toLowerCase();

  // Minimal mappings used by the app today
  if (lower.includes("base")) return "0x2105";
  if (lower.includes("avax") || lower.includes("avalanche")) return "0xa86a";
  if (lower.includes("bsc") || lower.includes("bnb")) return "0x38";
  if (lower.includes("eth") || lower.includes("ethereum") || lower.includes("ether")) return "0x1";
  if (lower.includes("lisk") || lower.includes("lsk")) return "0x46f";
  if (lower.includes("mantle") || lower.includes("mnt")) return "0x1388";
  if (lower.includes("test")) return "0x18";

  return null;
}

