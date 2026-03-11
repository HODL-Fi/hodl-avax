"use client";

export const dynamic = 'force-dynamic';

import AppHeader from "@/components/AppHeader";
import Link from "next/link";
import { ArrowLeftIcon } from "@customIcons";
import React from "react";
import Image from "next/image";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import RepayModal from "@/components/repay/RepayModal";
import RepayConfirmingModal from "@/components/repay/RepayConfirmingModal";
import RepayFailedModal from "@/components/repay/RepayFailedModal";
import RepaySuccessModal from "@/components/repay/RepaySuccessModal";
import RepayTxReceiptModal from "@/components/repay/RepayTxReceiptModal";
import { CustomInput } from "@/components/inputs";
import Modal from "@/components/ui/Modal";
import useGetActiveLoanPositions, { ActiveLoanPosition } from "@/hooks/vault/useGetActiveLoanPositions";
import { CHAIN_IDS } from "@/utils/constants/chainIds";
import { useNgnConversion } from "@/hooks/useNgnConversion";
import { useTokenPrices } from "@/hooks/prices/useTokenPrices";
import { mapHexChainIdToDextools, makeDextoolsPriceKey, isTokenNotFound } from "@/utils/prices/dextools";
import { useTokenMetadataBatch } from "@/hooks/prices/useTokenMetadata";
import { CNGN_BASE_ADDRESS, CNGN_DECIMALS } from "@/utils/constants/cngn";
import { getTokenDecimals } from "@/utils/constants/tokenDecimals";
import { useRepayLoan, type RepayLoanSuccessResponse } from "@/hooks/vault/useRepayLoan";
import { useRepayLoanWithNgn, type DepositAccount } from "@/hooks/vault/useRepayLoanWithNgn";
import { fireScreenConfetti } from "@/utils/confetti/fireConfetti";
import UgcShareOnSocialsModal from "@/components/ugc/UgcShareOnSocialsModal";
import { getApiErrorMessage } from "@/utils/api/errorMessages";

export default function RepayLoanDetailPage() {
  const params = useParams();
  const loanId = Number(params.id ?? "");
  const search = useSearchParams();
  const router = useRouter();
  const chainId = search.get("chainId") ?? "";
  const positionId = search.get("positionId") ?? "";
  
  const chainList = React.useMemo(() => Object.values(CHAIN_IDS), []);
  const { data: activeLoansByChain } = useGetActiveLoanPositions(chainList);
  const { convertUsdToNgn } = useNgnConversion();

  // Find the specific loan
  const loan = React.useMemo<ActiveLoanPosition | null>(() => {
    if (!activeLoansByChain || !chainId) return null;
    const loans = activeLoansByChain[chainId];
    if (!loans) return null;
    return loans.find((l) => l.loanId === loanId) ?? null;
  }, [activeLoansByChain, chainId, loanId]);

  // Freeze the loan so a successful repayment (which removes it from active loans) doesn't
  // instantly flip this page to "Loan not found" before user sees receipt/UGC.
  const [loanFrozen, setLoanFrozen] = React.useState<ActiveLoanPosition | null>(null);
  React.useEffect(() => {
    if (!loan) return;
    setLoanFrozen(loan);
  }, [loan]);

  const loanForUi = loan ?? loanFrozen;

  // Build price token requests for DEXTools
  const priceTokens = React.useMemo(() => {
    if (!loanForUi || !loanForUi.token) return [];
    const dextoolsChain = mapHexChainIdToDextools(chainId);
    if (!dextoolsChain) return [];
    return [{ chain: dextoolsChain, address: loanForUi.token.toLowerCase() }];
  }, [loanForUi, chainId]);

  const { data: tokenPrices } = useTokenPrices(priceTokens as any);
  const { data: tokenMetadata } = useTokenMetadataBatch(priceTokens as any);

  // Get token details with proper fallback
  const tokenDetails = React.useMemo(() => {
    if (!loanForUi || !loanForUi.token) {
      return { decimals: 18, symbol: "TOKEN", name: "Token" };
    }
    
    // Normalize token address for comparison
    const normalizeAddr = (addr: string) => {
      const cleaned = String(addr).trim().toLowerCase();
      return cleaned.startsWith('0x') ? cleaned : `0x${cleaned}`;
    };
    
    const tokenAddress = normalizeAddr(loanForUi.token);
    const cngnAddress = normalizeAddr(CNGN_BASE_ADDRESS);
    
    // First, check if it's a known token (cNGN)
    if (tokenAddress === cngnAddress) {
      return { decimals: CNGN_DECIMALS, symbol: "cNGN", name: "cNGN" };
    }
    
    // Then try DEXTools metadata
    let metadataDecimals: number | null = null;
    let metadataSymbol: string | null = null;
    let metadataName: string | null = null;
    
    if (tokenMetadata) {
      const dextoolsChain = mapHexChainIdToDextools(chainId);
      if (dextoolsChain) {
        const priceKey = makeDextoolsPriceKey(dextoolsChain, tokenAddress);
        const metadata = tokenMetadata[priceKey];
        
        if (metadata) {
          metadataDecimals = metadata.decimals ?? null;
          metadataSymbol = metadata.symbol ?? null;
          metadataName = metadata.name ?? null;
        }
      }
    }
    
    // Use getTokenDecimals with fallback chain: API -> known by symbol -> known by address -> 18
    const decimals = getTokenDecimals(metadataDecimals, metadataSymbol, tokenAddress);
    
    return {
      decimals,
      symbol: metadataSymbol ?? "TOKEN",
      name: metadataName ?? "Token",
    };
  }, [loanForUi, tokenMetadata, chainId]);

  // Normalize amount from smallest units to human-readable
  function normalizeAmount(raw: string | number, decimals: number): number {
    const n = Number(raw) || 0;
    if (!Number.isFinite(n)) return 0;
    return n / (10 ** decimals);
  }

  // Convert human-readable amount back to smallest units
  function toSmallestUnits(amount: number, decimals: number): string {
    const n = Number(amount) || 0;
    if (!Number.isFinite(n)) return "0";
    const result = BigInt(Math.floor(n * (10 ** decimals)));
    return result.toString();
  }

  // Get token price for calculations
  const tokenPriceUsd = React.useMemo(() => {
    if (!loanForUi?.token || !tokenPrices) return 0;
    const dextoolsChain = mapHexChainIdToDextools(chainId);
    if (!dextoolsChain) return 0;
    
    // Normalize address for price lookup
    const normalizeAddr = (addr: string) => {
      const cleaned = String(addr).trim().toLowerCase();
      return cleaned.startsWith('0x') ? cleaned : `0x${cleaned}`;
    };
    const tokenAddr = normalizeAddr(loanForUi.token);
    
    const priceKey = makeDextoolsPriceKey(dextoolsChain, tokenAddr);
    const priceResult = tokenPrices?.[priceKey];
    if (!priceResult || isTokenNotFound(priceResult)) return 0;
    return priceResult.price ?? 0;
  }, [loanForUi, tokenPrices, chainId]);

  // Calculate debt amount in NGN
  const debtAmount = React.useMemo(() => {
    if (!loanForUi) return 0;
    const normalized = normalizeAmount(loanForUi.debt, tokenDetails.decimals);
    if (tokenPriceUsd > 0) {
      const debtUsd = normalized * tokenPriceUsd;
      return convertUsdToNgn(debtUsd);
    }
    return normalized; // Fallback to token amount if price not available
  }, [loanForUi, tokenDetails, tokenPriceUsd, convertUsdToNgn]);

  // Calculate principal amount in NGN
  const principalAmount = React.useMemo(() => {
    if (!loanForUi) return 0;
    const normalized = normalizeAmount(loanForUi.principal, tokenDetails.decimals);
    if (tokenPriceUsd > 0) {
      const principalUsd = normalized * tokenPriceUsd;
      return convertUsdToNgn(principalUsd);
    }
    return normalized;
  }, [loanForUi, tokenDetails, tokenPriceUsd, convertUsdToNgn]);

  // Calculate repaid amount in NGN
  const repaidAmount = React.useMemo(() => {
    if (!loanForUi) return 0;
    const normalized = normalizeAmount(loanForUi.repaid, tokenDetails.decimals);
    if (tokenPriceUsd > 0) {
      const repaidUsd = normalized * tokenPriceUsd;
      return convertUsdToNgn(repaidUsd);
    }
    return normalized;
  }, [loanForUi, tokenDetails, tokenPriceUsd, convertUsdToNgn]);

  function formatNaira(n: number) {
    return `₦${new Intl.NumberFormat("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;
  }

  // Format amount - show token amount primarily (e.g., "100.00 cNGN")
  const amount = React.useMemo(() => {
    if (!loanForUi) return `0.00 ${tokenDetails.symbol}`;
    const normalized = normalizeAmount(loanForUi.debt, tokenDetails.decimals);
    
    if (normalized > 0) {
      const formatted = normalized >= 1 
        ? normalized.toFixed(2)
        : normalized >= 0.01
        ? normalized.toFixed(4)
        : normalized.toFixed(6);
      return `${formatted} ${tokenDetails.symbol}`;
    }
    
    return `0.00 ${tokenDetails.symbol}`;
  }, [loanForUi, tokenDetails]);
  
  // Also calculate NGN equivalent for display (optional)
  const amountNgn = React.useMemo(() => {
    if (!loanForUi || debtAmount <= 0) return null;
    return formatNaira(debtAmount);
  }, [loanForUi, debtAmount]);
  
  // Format timestamp
  const date = React.useMemo(() => {
    if (!loanForUi?.startTimestamp) return "N/A";
    const dateObj = new Date(loanForUi.startTimestamp * 1000);
    const day = dateObj.getDate();
    const month = dateObj.toLocaleDateString("en-US", { month: "short" });
    const hours = dateObj.getHours();
    const minutes = dateObj.getMinutes();
    const ampm = hours >= 12 ? "PM" : "AM";
    const displayHours = hours % 12 || 12;
    const displayMinutes = minutes.toString().padStart(2, "0");
    return `${day} ${month} at ${displayHours}:${displayMinutes}${ampm}`;
  }, [loanForUi]);

  // All hooks must be called before any early returns
  const status = React.useMemo(() => {
    if (!loanForUi) return null;
    return loanForUi.status === 1 ? ("pending" as const) : ("paid" as const);
  }, [loanForUi]);
  
  // Calculate outstanding debt in token units (not NGN) for validation
  const outstandingTokenAmount = React.useMemo(() => {
    if (!loanForUi) return 0;
    return normalizeAmount(loanForUi.debt, tokenDetails.decimals);
  }, [loanForUi, tokenDetails.decimals]);
  
  // Calculate outstanding debt in NGN for NGN repayment validation
  const outstandingNgnAmount = React.useMemo(() => {
    if (!loanForUi || debtAmount <= 0) return 0;
    return debtAmount;
  }, [loanForUi, debtAmount]);

  // Repayment currency selection: "cNGN" (token) or "NGN" (fiat via bank transfer)
  const [repayCurrency, setRepayCurrency] = React.useState<"cNGN" | "NGN">("cNGN");
  // Track if user explicitly selected "Max" so we can safely over-provision onchain
  const [repayIsMax, setRepayIsMax] = React.useState(false);
  
  // Initialize repay amount to the debt value when loan loads or currency changes
  const initialRepayAmount = React.useMemo(() => {
    if (!loanForUi) return "";
    if (repayCurrency === "cNGN") {
      // Format the token amount with appropriate precision
      const amount = outstandingTokenAmount;
      if (amount <= 0) return "";
      // Use enough decimals to avoid rounding issues
      if (amount >= 1) {
        return amount.toFixed(6).replace(/\.?0+$/, ""); // Remove trailing zeros
      } else if (amount >= 0.01) {
        return amount.toFixed(6).replace(/\.?0+$/, "");
      } else {
        return amount.toFixed(tokenDetails.decimals).replace(/\.?0+$/, "");
      }
    } else {
      // Format NGN amount
      const amount = outstandingNgnAmount;
      if (amount <= 0) return "";
      return amount.toFixed(2);
    }
  }, [loanForUi, repayCurrency, outstandingTokenAmount, outstandingNgnAmount, tokenDetails.decimals]);
  
  const [repayAmount, setRepayAmount] = React.useState("");
  const repayNumeric = React.useMemo(() => parseFloat((repayAmount || "").replace(/,/g, "")), [repayAmount]);
  
  // Update repay amount when initial value changes (loan loads or currency changes)
  React.useEffect(() => {
    if (initialRepayAmount) {
      setRepayAmount(initialRepayAmount);
      // Initial default is effectively a "max" suggestion, but keep buffer off
      // until the user explicitly hits the Max button.
      setRepayIsMax(false);
    }
  }, [initialRepayAmount]);
  
  // Validation - only check that it's a positive number (allow overpayment for testing)
  const repayValid = React.useMemo(() => {
    return Number.isFinite(repayNumeric) && repayNumeric > 0;
  }, [repayNumeric]);
  
  const [currencyModalOpen, setCurrencyModalOpen] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [success, setSuccess] = React.useState(false);
  const [receiptOpen, setReceiptOpen] = React.useState(false);
  const [ugcShareOpen, setUgcShareOpen] = React.useState(false);
  const [pendingExitAfterUgc, setPendingExitAfterUgc] = React.useState(false);
  const [lastRepayTx, setLastRepayTx] = React.useState<RepayLoanSuccessResponse | null>(null);
  const [lastRepayAmountLabel, setLastRepayAmountLabel] = React.useState<string>("");
  const [lastRepayTokenSymbol, setLastRepayTokenSymbol] = React.useState<string>("cNGN");
  const confirmTimerRef = React.useRef<number | null>(null);
  const confirmIntervalRef = React.useRef<number | null>(null);
  const [confirmingProgress, setConfirmingProgress] = React.useState(0);
  const [ngnDepositAccount, setNgnDepositAccount] = React.useState<DepositAccount | null>(null);
  const [ngnRepayError, setNgnRepayError] = React.useState<string | null>(null);

  // Repay loan mutation
  const repayLoanMutation = useRepayLoan();
  const repayLoanWithNgnMutation = useRepayLoanWithNgn();

  // Helper function to convert chainId (hex) to network name
  const chainIdToNetwork = React.useCallback((chainId: string): string => {
    const chainIdLower = chainId.toLowerCase();
    if (chainIdLower === "0x2105" || chainIdLower.includes("base")) return "base";
    if (chainIdLower === "0xa86a" || chainIdLower.includes("avax") || chainIdLower.includes("avalanche")) return "avalanche";
    if (chainIdLower === "0x38" || chainIdLower.includes("bsc") || chainIdLower.includes("bnb")) return "bsc";
    if (chainIdLower === "0x1" || chainIdLower.includes("eth") || chainIdLower.includes("ethereum")) return "ethereum";
    if (chainIdLower === "0x1388" || chainIdLower.includes("mantle")) return "mantle";
    if (chainIdLower === "0x46f" || chainIdLower.includes("lisk")) return "lisk";
    // Default to base if unknown
    return "base";
  }, []);

  // Convert repayment amount to smallest units
  // If cNGN: user enters token amount, convert to smallest units
  // If NGN: convert NGN -> USD -> token amount -> smallest units
  const repayAmountInSmallestUnits = React.useMemo(() => {
    if (!repayValid || !loanForUi || repayNumeric <= 0) return "0";
    
    // Helper: add a small buffer when user used "Max" so that
    // per-second interest doesn't leave a few units unpaid.
    const withMaxBuffer = (base: string) => {
      if (!repayIsMax) return base;
      try {
        let value = BigInt(base || "0");
        if (value <= BigInt(0)) return base;

        // 0.5% buffer in basis points
        const bufferBps = BigInt(50); // 0.50%
        const extraFromPercent = (value * bufferBps) / BigInt(10_000);

        // Minimum absolute buffer (in smallest units) to cover very small loans
        const minExtra = BigInt(10);
        const extra = extraFromPercent > minExtra ? extraFromPercent : minExtra;

        value += extra;
        return value.toString();
      } catch {
        return base;
      }
    };

    if (repayCurrency === "cNGN") {
      // User enters token amount directly (e.g., 100 cNGN), convert to smallest units
      const base = toSmallestUnits(repayNumeric, tokenDetails.decimals);
      return withMaxBuffer(base);
    } else {
      // User enters NGN amount, convert to token amount first
      if (tokenPriceUsd > 0) {
        // NGN -> USD -> Token amount
        const ngnToUsdRate = 1 / convertUsdToNgn(1); // Get USD per NGN
        const repayUsd = repayNumeric * ngnToUsdRate;
        const repayTokenAmount = repayUsd / tokenPriceUsd;
        const base = toSmallestUnits(repayTokenAmount, tokenDetails.decimals);
        return withMaxBuffer(base);
      }
      // Fallback: assume 1:1 if no price (shouldn't happen)
      const base = toSmallestUnits(repayNumeric, tokenDetails.decimals);
      return withMaxBuffer(base);
    }
  }, [repayValid, repayNumeric, loan, repayCurrency, tokenDetails.decimals, tokenPriceUsd, convertUsdToNgn, repayIsMax]);

  async function handleRepayLoan() {
    if (!loanForUi || !repayValid || repayAmountInSmallestUnits === "0") return;

    try {
      setConfirming(true);
      setConfirmingProgress(0);
      
      // Simulate progress while API call is in progress
      const progressInterval = window.setInterval(() => {
        setConfirmingProgress((p) => {
          const next = Math.min(p + 2, 90); // Stop at 90% until API responds
          return next;
        });
      }, 50);

      const tx = await repayLoanMutation.mutateAsync({
        amount: repayAmountInSmallestUnits,
        chainId: chainId,
        tokenAddress: loanForUi.token,
        loanId: String(loanForUi.loanId),
      });

      // Clear progress interval
      clearInterval(progressInterval);
      setConfirmingProgress(100);

      // Small delay to show 100%
      await new Promise((resolve) => setTimeout(resolve, 200));

      setConfirming(false);
      setSuccess(true);
      setLastRepayTx(tx);
      setPendingExitAfterUgc(true);
      // Freeze displayed values for the modals (loan might disappear from active loans immediately).
      const amountLabel =
        repayCurrency === "cNGN"
          ? `${repayNumeric.toFixed(2)} ${tokenDetails.symbol}`
          : formatNaira(repayNumeric);
      setLastRepayAmountLabel(amountLabel);
      setLastRepayTokenSymbol(repayCurrency === "cNGN" ? tokenDetails.symbol : "NGN");
    } catch (error) {
      setConfirming(false);
      setFailed(true);
      console.error("Repayment failed:", error);
    }
  }

  function startConfirming() {
    // This is called when user clicks "I have sent the money" in RepayModal
    if (repayCurrency === "cNGN") {
      // For cNGN: call the API to process the repayment
      handleRepayLoan();
    } else {
      // For NGN: order was already created when we got account details
      // Just show the confirming modal - backend will handle payment confirmation
      setOpen(false);
      setConfirming(true);
      setConfirmingProgress(0);
      // Note: For NGN repayments, we don't have a transaction hash yet
      // The backend will update the transaction status when payment is confirmed
    }
  }

  // Early return if loan not found
  if (!activeLoansByChain) {
    return (
      <div className="min-h-dvh px-2 pt-14 pb-4 text-left">
        <AppHeader
          title="Repay loan"
          fixed
          left={
            <Link href="/repayments" className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gray-100">
              <ArrowLeftIcon size={18} color="#374151" />
            </Link>
          }
        />
        <div className="mt-6 rounded-2xl bg-white p-6 text-center">
          <div className="text-[16px] font-medium text-gray-600">Loading loan details...</div>
        </div>
      </div>
    );
  }

  if (!loanForUi) {
    return (
      <div className="min-h-dvh px-2 pt-14 pb-4 text-left">
        <AppHeader
          title="Repay loan"
          fixed
          left={
            <Link href="/repayments" className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gray-100">
              <ArrowLeftIcon size={18} color="#374151" />
            </Link>
          }
        />
        <div className="mt-6 rounded-2xl bg-white p-6 text-center">
          <div className="text-[16px] font-medium text-gray-600">Loan not found</div>
          <div className="mt-2 text-[14px] text-gray-500">The loan you're looking for doesn't exist or has been repaid.</div>
          <Link href="/repayments" className="mt-4 inline-block rounded-[20px] bg-[#2200FF] px-4 py-2 text-[14px] font-medium text-white">
            Back to repayments
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh px-2 pt-14 pb-4 text-left">
      <AppHeader
        title="Repay loan"
        fixed
        left={
          <Link href="/repayments" className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gray-100">
            <ArrowLeftIcon size={18} color="#374151" />
          </Link>
        }
      />

      <div className="mx-auto mt-6 w-full max-w-[560px] rounded-2xl bg-white p-4 text-left shadow relative overflow-hidden">
        <div className="text-center">
          <div className="text-[28px] font-semibold tracking-tight">{amount}</div>
          {amountNgn && (
            <div className="mt-1 text-[14px] text-gray-500">≈ {amountNgn}</div>
          )}
          <div className={`mt-2 inline-flex rounded-full px-3 py-1 text-[12px] ${status === "pending" ? "bg-yellow-100 text-yellow-700" : "bg-emerald-100 text-emerald-700"}`}>
            {status === "pending" ? "Pending repayment" : "Repayment received"}
          </div>
        </div>

        <div className="mt-6 space-y-6">
          {/* Loan Details from API */}
          <Row left="Token" right={tokenDetails.symbol} />
          <Row left="Principal" right={formatNaira(principalAmount)} />
          <Row left="Repaid" right={formatNaira(repaidAmount)} />
          <Row left="Outstanding debt" right={amount} />
          <Row left="Annual rate" right={`${(loanForUi.annualRateBps / 100).toFixed(2)}%`} />
          <Row left="Penalty rate" right={`${(loanForUi.penaltyRateBps / 100).toFixed(2)}%`} />
          <Row left="Tenure" right={`${Math.floor(loanForUi.tenureSecond / 86400)} days`} />
          <Row left="Loan ID" right={String(loanForUi.loanId)} />
          <Row left="Position ID" right={String(loanForUi.positionId)} />
          <Row left="Start date" right={date} />
          
          {/* Commented out - not provided by API */}
          {/* <CollateralRow
            assets={[
              { symbol: "USDT", amount: "20", logo: "/assets/usdt.svg" },
              { symbol: "USDC", amount: "30", logo: "/assets/usdc.svg" },
              { symbol: "BNB", amount: "1.23", logo: "/assets/bnb.svg" },
            ]}
          /> */}
          {/* <Row left="Receiver details" right={"Hodl Pool\nBase Chain  |  0x1234...abcd"} /> */}
          {/* <Row left="Remark" right="Repayment scheduled" /> */}
          {/* <Row left="Transaction type" right="Money borrowed" /> */}
        </div>

        {status !== null && status === "pending" && (
          <div className="mt-6 rounded-[16px] border border-gray-200 bg-white p-4">
            <div className="flex items-center justify-between text-[14px]">
              <div className="text-gray-600">Amount to repay</div>
              <button
                type="button"
                className="text-[#2200FF] cursor-pointer"
                onClick={() => {
                  // User explicitly wants to repay everything
                  setRepayIsMax(true);
                  if (repayCurrency === "cNGN") {
                    // Set exact debt amount in token units with proper precision
                    const amount = outstandingTokenAmount;
                    if (amount > 0) {
                      // Use enough decimals to avoid rounding issues
                      if (amount >= 1) {
                        setRepayAmount(amount.toFixed(6).replace(/\.?0+$/, ""));
                      } else if (amount >= 0.01) {
                        setRepayAmount(amount.toFixed(6).replace(/\.?0+$/, ""));
                      } else {
                        setRepayAmount(amount.toFixed(tokenDetails.decimals).replace(/\.?0+$/, ""));
                      }
                    }
                  } else {
                    // Set exact debt amount in NGN
                    const amount = outstandingNgnAmount;
                    if (amount > 0) {
                      setRepayAmount(amount.toFixed(2));
                    }
                  }
                }}
              >
                Max
              </button>
            </div>
            <div className="mt-2">
              <CustomInput
                value={repayAmount}
                onChange={(val) => {
                  // Any manual edit cancels "Max" behaviour
                  setRepayIsMax(false);
                  setRepayAmount(val);
                }}
                tokenLabel={repayCurrency}
                tokenIconSrc={repayCurrency === "cNGN" ? "/assets/cngn.svg" : "/fiat/ngn.svg"}
                onDropdownClick={() => setCurrencyModalOpen(true)}
                invalid={Boolean(repayAmount) && !repayValid}
              />
            </div>
            <div className="mt-2 text-[12px] text-gray-600">
              Outstanding: <span className="font-medium">
                {repayCurrency === "cNGN" ? amount : (amountNgn || "₦0.00")}
              </span>
            </div>
            {repayCurrency === "NGN" && ngnRepayError && (
              <div className="mt-2 rounded-[12px] bg-red-50 border border-red-200 p-3">
                <p className="text-[13px] text-red-600">{ngnRepayError}</p>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="fixed inset-x-0 z-10 bottom-[calc(max(env(safe-area-inset-bottom),8px)+64px)]">
        <div className="mx-auto w-full max-w-[560px] bg-white/80 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur supports-[backdrop-filter]:bg-white/60">
          {status === "pending" ? (
            <div className="flex items-center gap-2">
              <button
                onClick={async () => {
                  if (repayCurrency === "cNGN") {
                    // For cNGN: call API directly, skip bank transfer modal
                    handleRepayLoan();
                  } else {
                    // For NGN: call API to get account details first
                    if (!loanForUi || !repayValid) return;
                    
                    setNgnRepayError(null);
                    
                    try {
                      const network = chainIdToNetwork(chainId);
                      const response = await repayLoanWithNgnMutation.mutateAsync({
                        amount: repayNumeric.toString(),
                        network: network,
                        loanId: String(loanForUi.loanId),
                        tokenAddress: loanForUi.token,
                      });
                      
                      if (response.data?.depositAccount) {
                        setNgnDepositAccount(response.data.depositAccount);
                        setOpen(true);
                      } else {
                        setNgnRepayError("Failed to get account details. Please try again.");
                      }
                    } catch (err) {
                      setNgnRepayError(getApiErrorMessage(err));
                    }
                  }
                }}
                disabled={!repayValid || repayLoanMutation.isPending || repayLoanWithNgnMutation.isPending}
                className={`w-full rounded-[20px] px-4 py-3 text-[14px] font-medium text-center ${repayValid && !repayLoanMutation.isPending && !repayLoanWithNgnMutation.isPending ? "bg-[#2200FF] text-white cursor-pointer" : "bg-gray-200 text-gray-500 cursor-not-allowed"}`}
              >
                {repayLoanMutation.isPending || repayLoanWithNgnMutation.isPending ? "Processing..." : "Repay now"}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link href="/repayments" className="w-full rounded-[20px] bg-gray-200 px-4 py-3 text-[14px] font-medium text-center">Done</Link>
            </div>
          )}
        </div>
      </div>

      {status === "pending" && (
        <>
          {/* Currency selection modal */}
          <Modal open={currencyModalOpen} onClose={() => setCurrencyModalOpen(false)}>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-[18px] font-semibold">Select repayment currency</div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setCurrencyModalOpen(false)}
                  className="rounded-full p-2 text-gray-600 hover:bg-gray-100 cursor-pointer"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setRepayCurrency("cNGN");
                    setRepayAmount("");
                    setCurrencyModalOpen(false);
                    setNgnDepositAccount(null);
                    setNgnRepayError(null);
                  }}
                  className={`w-full rounded-[16px] border-2 p-4 text-left transition-colors ${
                    repayCurrency === "cNGN"
                      ? "border-[#2200FF] bg-[#2200FF]/5"
                      : "border-gray-200 bg-white hover:border-gray-300"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white border border-gray-200">
                      <Image src="/assets/cngn.svg" alt="cNGN" width={24} height={24} />
                    </div>
                    <div className="flex-1">
                      <div className="text-[16px] font-semibold">cNGN</div>
                      <div className="text-[12px] text-gray-500">Pay with token</div>
                    </div>
                    {repayCurrency === "cNGN" && (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-[#2200FF]">
                        <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRepayCurrency("NGN");
                    setRepayAmount("");
                    setCurrencyModalOpen(false);
                    setNgnDepositAccount(null);
                    setNgnRepayError(null);
                  }}
                  className={`w-full rounded-[16px] border-2 p-4 text-left transition-colors ${
                    repayCurrency === "NGN"
                      ? "border-[#2200FF] bg-[#2200FF]/5"
                      : "border-gray-200 bg-white hover:border-gray-300"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white border border-gray-200">
                      <Image src="/fiat/ngn.svg" alt="NGN" width={24} height={24} />
                    </div>
                    <div className="flex-1">
                      <div className="text-[16px] font-semibold">NGN</div>
                      <div className="text-[12px] text-gray-500">Pay via bank transfer</div>
                    </div>
                    {repayCurrency === "NGN" && (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-[#2200FF]">
                        <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </div>
                </button>
              </div>
            </div>
          </Modal>

          {/* RepayModal only shown for NGN (fiat) repayment via bank transfer */}
          {repayCurrency === "NGN" && ngnDepositAccount && (
            <RepayModal
              open={open}
              onClose={() => {
                setOpen(false);
                setNgnDepositAccount(null);
                setNgnRepayError(null);
              }}
              amount={repayValid ? formatNaira(repayNumeric) : (amountNgn || "₦0.00")}
              accountNumber={ngnDepositAccount.accountNumber}
              bankName={ngnDepositAccount.bankName}
              accountName={ngnDepositAccount.accountName}
              seconds={30 * 60}
              onConfirmSent={startConfirming}
              onCancelConfirmed={() => {
                setOpen(false);
                setNgnDepositAccount(null);
                setNgnRepayError(null);
                setFailed(true);
              }}
            />
          )}

          {/* Error message for NGN repayment */}
          {repayCurrency === "NGN" && ngnRepayError && (
            <Modal open={true} onClose={() => setNgnRepayError(null)}>
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <div className="text-[18px] font-semibold">Repayment failed</div>
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={() => setNgnRepayError(null)}
                    className="rounded-full p-2 text-gray-600 hover:bg-gray-100 cursor-pointer"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>
                <div className="rounded-[12px] bg-red-50 border border-red-200 p-3">
                  <p className="text-[13px] text-red-600">{ngnRepayError}</p>
                </div>
                <button
                  type="button"
                  className="w-full rounded-[20px] bg-[#2200FF] px-4 py-3 text-[14px] font-medium text-white cursor-pointer"
                  onClick={() => setNgnRepayError(null)}
                >
                  Close
                </button>
              </div>
            </Modal>
          )}
          <RepayConfirmingModal
            open={confirming}
            onClose={() => setConfirming(false)}
            amount={
              repayValid
                ? repayCurrency === "cNGN"
                  ? `${repayNumeric.toFixed(2)} ${tokenDetails.symbol}`
                  : formatNaira(repayNumeric)
                : repayCurrency === "cNGN"
                ? amount
                : (amountNgn || "₦0.00")
            }
            progress={repayCurrency === "NGN" ? undefined : confirmingProgress}
            isTokenPayment={repayCurrency === "cNGN"}
            showCompleted={repayCurrency === "NGN"}
          />
          <RepayFailedModal
            open={failed}
            onClose={() => setFailed(false)}
            title={repayLoanMutation.error ? "Repayment failed" : "Payment cancelled"}
            message={
              repayLoanMutation.error
                ? getApiErrorMessage(repayLoanMutation.error)
                : "You closed the repayment flow. You can try again whenever you're ready."
            }
            onRetry={() => {
              setFailed(false);
              if (repayLoanMutation.error) {
                // Retry the API call
                handleRepayLoan();
              } else {
                // Reopen the modal
                setOpen(true);
              }
            }}
          />
           <RepaySuccessModal
             open={success}
             onClose={() => {
               setSuccess(false);
               void (async () => {
                 await fireScreenConfetti();
                 window.setTimeout(() => setUgcShareOpen(true), 450);
               })();
             }}
             amount={lastRepayAmountLabel || (repayValid ? (repayCurrency === "cNGN" ? `${repayNumeric.toFixed(2)} ${tokenDetails.symbol}` : formatNaira(repayNumeric)) : (repayCurrency === "cNGN" ? amount : (amountNgn || "₦0.00")))}
             onViewReceipt={() => {
               setSuccess(false);
               setReceiptOpen(true);
             }}
           />

           <RepayTxReceiptModal
             open={receiptOpen}
             onClose={() => {
               setReceiptOpen(false);
               void (async () => {
                 await fireScreenConfetti();
                 window.setTimeout(() => setUgcShareOpen(true), 650);
               })();
             }}
             tx={lastRepayTx as any}
             amountLabel={lastRepayAmountLabel || (repayValid ? (repayCurrency === "cNGN" ? `${repayNumeric.toFixed(2)} ${tokenDetails.symbol}` : formatNaira(repayNumeric)) : (repayCurrency === "cNGN" ? amount : (amountNgn || "₦0.00")))}
             tokenSymbol={lastRepayTokenSymbol || tokenDetails.symbol}
             tokenIconSrc={repayCurrency === "cNGN" ? "/assets/cngn.svg" : undefined}
           />

           <UgcShareOnSocialsModal
             open={ugcShareOpen}
             onClose={() => {
               setUgcShareOpen(false);
               if (pendingExitAfterUgc) {
                 setPendingExitAfterUgc(false);
                 router.push("/repayments");
               }
             }}
             action="repayment"
           />
        </>
      )}
    </div>
  );
}

function Row({ left, right }: { left: string; right: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="text-[14px] font-medium text-gray-500">{left}</div>
      <div className="text-right text-[14px] whitespace-pre-line">{right}</div>
    </div>
  );
}

function CollateralRow({ assets }: { assets: { symbol: string; amount: string; logo: string }[] }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="text-[14px] font-medium text-gray-500">Collateralized assets</div>
      <div className="flex flex-wrap justify-end gap-2">
        {assets.map((a) => (
          <span key={`${a.symbol}-${a.amount}`} className="inline-flex items-center gap-1 rounded-full border border-gray-200 px-2 py-1 text-[12px] text-gray-800">
            <Image src={a.logo} alt={a.symbol} width={16} height={16} className="rounded-full" />
            <span>
              {a.amount}
              {a.symbol}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
