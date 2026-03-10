import { TxHistory } from "@/hooks/user/useGetUserTxHistory";
import { CNGN_ADDRESSES, CNGN_BASE_ADDRESS, CNGN_MANTLE_ADDRESS } from "@/utils/constants/cngn";
import { getTokenDecimals, ETHER_ADDRESS, getKnownTokenSymbol } from "@/utils/constants/tokenDecimals";

export type ParsedTransactionType = "borrow" | "repay" | "deposit" | "withdraw" | "swap" | "offramp" | "onramp" | "send";
export type ParsedTransactionStatus = "success" | "pending" | "failed" | "initiated" | "validated" | "completed" | "refunded";

export interface ParsedTransaction {
  id: string;
  type: ParsedTransactionType;
  status: ParsedTransactionStatus;
  amount: string; // Raw amount in smallest units
  normalizedAmount: number; // Normalized amount (human-readable)
  tokenAddress: string | null;
  tokenSymbol: string | null;
  tokenDecimals: number;
  transactionHash: string;
  walletType: string;
  createdAt: string;
  updatedAt: string;
  remark: string;
  transactionNo?: string;
  receiver?: {
    name: string;
    accountNumber: string;
    bankName: string;
    currency?: string;
  };
}

/**
 * Extract token address from remark string
 * Pattern: "Action AMOUNT of 0x... to/from vault"
 */
export function extractTokenAddress(remark: string): string | null {
  // Match Ethereum address pattern (0x followed by 40 hex characters)
  const addressPattern = /0x[a-fA-F0-9]{40}/;
  const match = remark.match(addressPattern);
  return match ? match[0] : null;
}

/**
 * Determine transaction type from transactionType and remark
 */
export function determineTransactionType(
  transactionType: TxHistory["transactionType"],
  remark: string
): ParsedTransactionType {
  if (transactionType === "BORROW") {
    // Check if it's a repay (to vault) or borrow (from vault)
    if (remark.toLowerCase().includes("to vault")) {
      return "repay";
    } else if (remark.toLowerCase().includes("from vault")) {
      return "borrow";
    }
    // Default to borrow if unclear
    return "borrow";
  }
  
  if (transactionType === "DEPOSIT") {
    return "deposit";
  }
  
  if (transactionType === "WITHDRAW") {
    return "withdraw";
  }
  
  if (transactionType === "SWAP") {
    // Check if it's an offramp transaction
    if (remark.toLowerCase().includes("off-ramp") || remark.toLowerCase().includes("offramp")) {
      return "offramp";
    }
    // Check if it's an onramp transaction (sourceChain is "bank" or remark contains "on-ramp")
    // Note: We'll check sourceChain in parseTransaction since it's not available in this function signature
    return "swap";
  }
  
  if (transactionType === "SEND") {
    return "send";
  }
  
  if (transactionType === "REPAY") {
    return "repay";
  }
  
  // Fallback
  return "deposit";
}

/**
 * Normalize transaction status
 * Handles both legacy statuses (SUCCESS, PENDING, FAILED) and new swap statuses
 * (Initiated, Pending, Validated, Completed, Refunded)
 */
export function normalizeStatus(status: TxHistory["status"]): ParsedTransactionStatus {
  // Normalize to uppercase for comparison (handles any case from backend)
  const statusUpper = String(status).toUpperCase();
  
  // Legacy statuses
  if (statusUpper === "SUCCESS") return "success";
  if (statusUpper === "FAILED") return "failed";
  
  // New swap statuses (case-insensitive matching)
  if (statusUpper === "INITIATED") return "initiated";
  if (statusUpper === "PENDING") return "pending";
  if (statusUpper === "VALIDATED") return "validated";
  if (statusUpper === "COMPLETED") return "completed";
  if (statusUpper === "REFUNDED") return "refunded";
  
  // Default fallback
  return "success";
}

/**
 * Parse a raw transaction from API into a structured format
 */
export function parseTransaction(
  tx: TxHistory,
  tokenMetadata?: { symbol?: string | null; decimals?: number | null; name?: string | null }
): ParsedTransaction {
  // For SWAP and REPAY transactions, get token address from collateralAssets if available
  // This handles offramp (SWAP) and NGN repayments (REPAY with sourceChain === "bank")
  let tokenAddress: string | null = null;
  if ((tx.transactionType === "SWAP" || tx.transactionType === "REPAY") && tx.collateralAssets && tx.collateralAssets.length > 0) {
    tokenAddress = tx.collateralAssets[0].toLowerCase();
  } else {
    tokenAddress = extractTokenAddress(tx.remark);
  }
  
  let type = determineTransactionType(tx.transactionType, tx.remark);
  
  // Check if this is an on-ramp transaction (SWAP with sourceChain === "bank" or remark contains "on-ramp")
  const isOnramp = type === "swap" && (tx.sourceChain === "bank" || tx.remark.toLowerCase().includes("on-ramp") || tx.remark.toLowerCase().includes("onramp"));
  
  if (isOnramp) {
    type = "onramp";
    // For on-ramp, the token is always cNGN on the target chain
    // Get cNGN address for the target chain
    if (tx.targetChain) {
      const targetChainLower = tx.targetChain.toLowerCase();
      // Map target chain to cNGN address
      if (targetChainLower === "base" || targetChainLower.includes("base")) {
        tokenAddress = CNGN_BASE_ADDRESS.toLowerCase();
      } else if (targetChainLower === "mantle" || targetChainLower.includes("mantle")) {
        tokenAddress = CNGN_MANTLE_ADDRESS.toLowerCase();
      } else {
        // Default to base cNGN address
        tokenAddress = CNGN_BASE_ADDRESS.toLowerCase();
      }
    } else {
      // Fallback to base cNGN address
      tokenAddress = CNGN_BASE_ADDRESS.toLowerCase();
    }
  }
  
  const status = normalizeStatus(tx.status);
  
  // Check if this is Ether (special address), cNGN, or Mantle native token
  let tokenSymbol = tokenMetadata?.symbol ?? null;
  if (tokenAddress) {
    const normalizedAddr = tokenAddress.toLowerCase().trim();
    const etherAddr = ETHER_ADDRESS.toLowerCase();
    const isPlaceholderAddress = normalizedAddr === etherAddr;
    
    // For on-ramp transactions, token is always cNGN
    if (type === "onramp") {
      tokenSymbol = "cNGN";
    } else {
      // Check if this is Mantle native token (placeholder address on Mantle chain)
      const isMantleChain = tx.walletType?.toLowerCase().includes("mantle");
      if (isMantleChain && isPlaceholderAddress) {
        tokenSymbol = "MNT";
      } else if (normalizedAddr === etherAddr) {
        tokenSymbol = "ETH";
      } else if (CNGN_ADDRESSES.includes(normalizedAddr)) {
        tokenSymbol = "cNGN";
      } else if (!tokenSymbol) {
        // Fallback to known token symbols if DEXTools didn't provide one
        tokenSymbol = getKnownTokenSymbol(normalizedAddr);
      }
    }
  }
  
  // Determine token decimals
  const decimals = getTokenDecimals(
    tokenMetadata?.decimals ?? null,
    tokenSymbol ?? null,
    tokenAddress ?? undefined
  );
  
  // Normalize amount
  // For offramp/onramp transactions, amount is already in human-readable format (no decimals needed)
  // For REPAY with sourceChain === "bank" (NGN repayments), amount is also human-readable (NGN amount)
  const rawAmount = Number(tx.amount) || 0;
  let normalizedAmount: number;
  const isNgnRepayment = type === "repay" && tx.sourceChain === "bank";
  if (type === "offramp" || type === "onramp" || isNgnRepayment) {
    // Already human-readable (NGN amount for repayments, token amount for onramp/offramp)
    normalizedAmount = rawAmount;
  } else {
    normalizedAmount = rawAmount / (10 ** decimals);
  }
  
  return {
    id: String(tx.id),
    type,
    status,
    amount: tx.amount,
    normalizedAmount,
    tokenAddress,
    tokenSymbol,
    tokenDecimals: decimals,
    transactionHash: String(tx.transactionHash),
    walletType: tx.walletType,
    createdAt: tx.createdAt,
    updatedAt: tx.updatedAt,
    remark: tx.remark,
    transactionNo: tx.transactionNo,
    receiver: tx.receiver,
  };
}

/**
 * Check if token is cNGN
 */
export function isCngnToken(tokenAddress: string | null): boolean {
  if (!tokenAddress) return false;
  const normalized = tokenAddress.toLowerCase().trim();
  return CNGN_ADDRESSES.includes(normalized) || CNGN_ADDRESSES.some(addr => normalized === `0x${addr}`);
}

