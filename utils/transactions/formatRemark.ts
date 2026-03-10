import type { ParsedTransaction } from "@/utils/transactions/parseTransaction";

function formatNumber(n: number, maxDecimals: number) {
  if (!Number.isFinite(n)) return "0";
  const s = n.toLocaleString("en-US", {
    maximumFractionDigits: maxDecimals,
  });
  return s;
}

function formatTokenAmountOnly(tx: ParsedTransaction) {
  const amt = tx.normalizedAmount;
  // Similar thresholds to formatTransactionAmount, but without secondary values.
  let maxDecimals = 6;
  if (amt >= 1) maxDecimals = 2;
  else if (amt >= 0.01) maxDecimals = 4;
  return formatNumber(amt, maxDecimals);
}

/**
 * Turn backend/internal remarks into user-friendly copy.
 * Falls back to the raw remark if we can't confidently parse/format it.
 */
export function formatTransactionRemarkForUsers(tx: ParsedTransaction): string {
  const raw = (tx.remark ?? "").trim();
  if (!raw) return "";

  const symbol = tx.tokenSymbol ?? "TOKEN";
  const amount = formatTokenAmountOnly(tx);

  // Common patterns in your API remarks:
  // - "Repay X of 0x... to vault"
  // - "Borrow X of 0x... from vault"
  // - "Deposit X of 0x... to vault"
  // - "Withdraw X of 0x... from vault"
  // - "Off-ramp of 5000 CNGN to Guaranty Trust Bank"

  if (tx.type === "repay") {
    return `Loan repayment • ${amount} ${symbol}`;
  }

  if (tx.type === "borrow") {
    return `Loan disbursed • ${amount} ${symbol}`;
  }

  if (tx.type === "deposit") {
    return `Collateral deposited • ${amount} ${symbol}`;
  }

  if (tx.type === "withdraw") {
    return `Collateral withdrawn • ${amount} ${symbol}`;
  }

  if (tx.type === "offramp") {
    // Prefer parsing destination bank name from remark if present.
    const m = raw.match(/off-?ramp\s+of\s+([\d.,]+)\s+([A-Za-z0-9]+)\s+to\s+(.+)$/i);
    if (m) {
      const amtStr = m[1];
      const tok = m[2];
      const to = m[3].trim();
      // Amount for offramp is already human-readable (per parseTransaction)
      return `Off-ramp • ${amtStr} ${tok}${to ? ` • ${to}` : ""}`;
    }
    return `Off-ramp • ${amount} ${symbol}`;
  }

  if (tx.type === "onramp") {
    // Parse on-ramp transaction: "On-ramp of 20000 to wallet on base chain"
    const m = raw.match(/on-?ramp\s+of\s+([\d.,]+)\s+to\s+wallet\s+on\s+(\w+)\s+chain/i);
    if (m) {
      const amtStr = m[1];
      const chain = m[2];
      // For on-ramp: NGN (fiat) → cNGN (token)
      // Show: "On-ramp • ₦20,000 → 20,000 cNGN"
      return `On-ramp • ₦${amtStr} → ${amount} ${symbol}`;
    }
    // Fallback: show NGN → cNGN conversion
    return `On-ramp • ₦${amount} → ${amount} ${symbol}`;
  }

  // If we got here, keep the raw remark but strip obvious token addresses
  // so users don't see `0x...` noise.
  const withoutAddresses = raw.replace(/0x[a-fA-F0-9]{40}/g, "token");
  return withoutAddresses;
}

