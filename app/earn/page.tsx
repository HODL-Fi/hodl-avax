"use client";

import React from "react";
import BorrowTopNav from "@/components/BorrowTopNav";
import { VisibilityProvider } from "@/components/visibility";
import BalanceRow from "@/components/BalanceRow";
import Modal from "@/components/ui/Modal";
import CustomInput from "@/components/inputs/CustomInput";
import TxConfirmModal from "@/components/wallet/TxConfirmModal";
import ProcessingModal from "@/components/wallet/ProcessingModal";
import TxSuccessModal from "@/components/wallet/TxSuccessModal";
import TxFailedModal from "@/components/wallet/TxFailedModal";
import InfoTooltip from "@/components/ui/InfoTooltip";
import RepayModal from "@/components/repay/RepayModal";
import RepayConfirmingModal from "@/components/repay/RepayConfirmingModal";
import { useEarnDeposit } from "@/hooks/earn/useEarnDeposit";
import { useEarnWithdraw } from "@/hooks/earn/useEarnWithdraw";
import { useGetEarnVaultShares } from "@/hooks/earn/useGetEarnVaultShares";
import { useGetEarnMetrics } from "@/hooks/earn/useGetEarnMetrics";
import { useEarnWithNgn, type DepositAccount as EarnDepositAccount } from "@/hooks/earn/useEarnWithNgn";
import useGetInterestRate from "@/hooks/vault/useGetInterestRate";
import { getApiErrorMessage } from "@/utils/api/errorMessages";
import { CHAIN_IDS } from "@/utils/constants/chainIds";
import { CNGN_ADDRESSES, CNGN_DECIMALS } from "@/utils/constants/cngn";
import { useGetAllChainBalances } from "@/hooks/wallet/useGetTokenWalletBalance";
import Image from "next/image";

export default function EarnPage() {
  const [tab, setTab] = React.useState<"lp" | "mm">("lp");

  return (
    <div className="min-h-dvh">
      <VisibilityProvider>
        <main className="px-3 text-left">
          <div className="sticky top-0 z-20 bg-white/80 backdrop-blur supports-[backdrop-filter]:bg-white/60">
            <BorrowTopNav title="Earn" subtitle="Supply cNGN to earn yield in two ways" />
          </div>

          <section className="mt-4">
            <div className="inline-flex rounded-full bg-gray-100 p-1">
              <button type="button" className={`rounded-full px-4 py-1.5 text-[14px] font-medium ${tab === "lp" ? "bg-white shadow" : "text-gray-700"}`} onClick={() => setTab("lp")}>Liquidity Pool</button>
              <button type="button" className={`rounded-full px-4 py-1.5 text-[14px] font-medium ${tab === "mm" ? "bg-white shadow" : "text-gray-700"}`} onClick={() => setTab("mm")}>
                Money Market
                <span className="ml-1.5 rounded-full bg-gray-200 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-gray-600">Soon</span>
              </button>
            </div>
          </section>

          {tab === "lp" ? <LiquidityPoolCard /> : <MoneyMarketComingSoon />}
        </main>
      </VisibilityProvider>
    </div>
  );
}

function LiquidityPoolCard() {
  // Use Base chain ID
  const chainId = CHAIN_IDS.BASE || "0x2105";

  // Fetch metrics and vault shares
  const { data: metricsData, isLoading: metricsLoading } = useGetEarnMetrics(chainId);
  const { data: vaultSharesData, isLoading: vaultSharesLoading } = useGetEarnVaultShares(chainId);
  const { data: interestRateData, isLoading: interestRateLoading } = useGetInterestRate(chainId);
  
  // Normalize amount from smallest units (6 decimals for cNGN) to human-readable format
  const normalizeAmount = React.useCallback((raw: string | number, decimals: number = 6): number => {
    const n = Number(raw) || 0;
    if (!Number.isFinite(n)) return 0;
    return n / (10 ** decimals);
  }, []);
  
  // Fetch wallet balances from store (uses React Query cache, no duplicate API call)
  const { data: balancesByChain } = useGetAllChainBalances([chainId]);
  
  // Get cNGN wallet balance from balancesByChain
  // Note: API returns balances already normalized (human-readable), not in smallest units
  const cngnWalletBalance = React.useMemo(() => {
    if (!balancesByChain || !balancesByChain[chainId]) return 0;
    const chainBalances = balancesByChain[chainId];
    const cngnToken = chainBalances.find((token) => 
      CNGN_ADDRESSES.includes(token.contractAddress?.toLowerCase() || "")
    );
    if (!cngnToken) return 0;
    // API returns balance already normalized (human-readable format)
    const amount = Number(cngnToken.balance);
    return Number.isFinite(amount) ? amount : 0;
  }, [balancesByChain, chainId]);

  // Parse API data - amounts are in smallest units (6 decimals for cNGN)
  const totalSupplied = React.useMemo(() => {
    if (!metricsData?.data?.totalSupply) return 0;
    // totalSupply is in smallest units (6 decimals), normalize to human-readable
    return normalizeAmount(metricsData.data.totalSupply, 6);
  }, [metricsData, normalizeAmount]);

  const borrowed = React.useMemo(() => {
    const raw = metricsData?.data?.totalBorrows;
    if (!raw) return 0;
    // totalBorrows is in smallest units (6 decimals), normalize to human-readable
    return normalizeAmount(raw, 6);
  }, [metricsData, normalizeAmount]);

  const userSupply = React.useMemo(() => {
    if (!vaultSharesData?.data?.assets) return 0;
    // assets is in smallest units (6 decimals), normalize to human-readable
    return normalizeAmount(vaultSharesData.data.assets, 6);
  }, [vaultSharesData, normalizeAmount]);

  // APR from backend interest rate endpoint (basis points => percent)
  const apr = React.useMemo(() => {
    const bps = interestRateData?.interestRate;
    if (typeof bps !== "number" || !Number.isFinite(bps)) return 0;
    return bps / 100; // e.g. 500 => 5.00% APR
  }, [interestRateData]);

  // Estimated earned - simplified calculation based on user supply and APR
  const lpEarned = React.useMemo(() => {
    if (userSupply <= 0) return 0;
    // Simple estimation: assume average time in pool (could be improved with actual deposit timestamp)
    const estimatedDays = 30; // placeholder
    const dailyRate = apr / 100 / 365;
    return userSupply * dailyRate * estimatedDays;
  }, [userSupply, apr]);

  // Mutations
  const depositMutation = useEarnDeposit();
  const withdrawMutation = useEarnWithdraw();
  const earnWithNgnMutation = useEarnWithNgn();

  const [editOpen, setEditOpen] = React.useState<false | "supply" | "withdraw" | "">(false);
  const [supplyCurrency, setSupplyCurrency] = React.useState<"NGN" | "cNGN">("cNGN");
  const [currencyModalOpen, setCurrencyModalOpen] = React.useState(false);
  const [virtualAccountOpen, setVirtualAccountOpen] = React.useState(false);
  const [confirmingOpen, setConfirmingOpen] = React.useState(false);
  const [amount, setAmount] = React.useState<string>("");
  const [depositAccount, setDepositAccount] = React.useState<EarnDepositAccount | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const amtNum = parseFloat(amount.replace(/,/g, "") || "0");
  const isSupply = editOpen === "supply";
  const isWithdraw = editOpen === "withdraw";
  const invalid = React.useMemo(() => {
    if (amount === "") return false;
    if (amtNum <= 0) return true;
    if (isWithdraw && amtNum > userSupply) return true;
    return false;
  }, [amount, amtNum, isWithdraw, userSupply]);

  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [processingOpen, setProcessingOpen] = React.useState(false);
  const [successOpen, setSuccessOpen] = React.useState(false);
  const [failedOpen, setFailedOpen] = React.useState(false);

  // Chain ID to network name converter
  const chainIdToNetwork = React.useCallback((chainId: string): string => {
    const chainIdLower = chainId.toLowerCase();
    if (chainIdLower === "0x2105" || chainIdLower.includes("base")) return "base";
    if (chainIdLower === "0xa86a" || chainIdLower.includes("avax") || chainIdLower.includes("avalanche")) return "avalanche";
    if (chainIdLower === "0x1388" || chainIdLower.includes("mantle")) return "mantle";
    return "base"; // default
  }, []);

  function formatNaira(n: number) {
    return `₦${new Intl.NumberFormat("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;
  }

  function openFlow(kind: "supply" | "withdraw") {
    setAmount("");
    setError(null);
    setSupplyCurrency("cNGN"); // Reset to default
    setEditOpen(kind);
  }

  async function handleConfirm() {
    if (isSupply) {
      // For supply, check which currency is selected
      if (supplyCurrency === "NGN") {
        // NGN deposit flow
        await handleNgnDeposit();
      } else {
        // cNGN deposit flow - show confirmation
        setEditOpen(false);
        setConfirmOpen(true);
      }
      return;
    }

    // Withdraw flow - show confirmation first
    setEditOpen(false);
    setConfirmOpen(true);
  }

  // Convert human-readable amount to smallest units (6 decimals for cNGN)
  const toSmallestUnits = React.useCallback((amount: number, decimals: number = 6): string => {
    const multiplied = amount * (10 ** decimals);
    return Math.floor(multiplied).toString();
  }, []);

  async function handleConfirmWithdraw() {
    setConfirmOpen(false);
    setProcessingOpen(true);
    setError(null);

    try {
      // Convert to smallest units (6 decimals)
      const amountInSmallestUnits = toSmallestUnits(amtNum, 6);
      await withdrawMutation.mutateAsync({
        amount: amountInSmallestUnits,
        chainId: chainId,
      });
      setProcessingOpen(false);
      setSuccessOpen(true);
      setAmount("");
    } catch (err) {
      setProcessingOpen(false);
      setError(getApiErrorMessage(err));
      setFailedOpen(true);
    }
  }

  async function handleNgnDeposit() {
    if (amtNum <= 0) {
      setError("Please enter a valid amount");
      return;
    }
    
    setError(null);
    setEditOpen(false);
    
    try {
      const amountString = amtNum.toString();
      const network = chainIdToNetwork(chainId);
      const response = await earnWithNgnMutation.mutateAsync({
        amount: amountString,
        network: network,
      });
      
      if (response.data?.depositAccount) {
        setDepositAccount(response.data.depositAccount);
        setVirtualAccountOpen(true);
      } else {
        setError("Failed to get account details. Please try again.");
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  }

  async function handleConfirmCngnDeposit() {
    setConfirmOpen(false);
    setProcessingOpen(true);
    setError(null);

    try {
      // Convert to smallest units (6 decimals)
      const amountInSmallestUnits = toSmallestUnits(amtNum, 6);
      await depositMutation.mutateAsync({
        amount: amountInSmallestUnits,
        chainId: chainId,
      });
      setProcessingOpen(false);
      setSuccessOpen(true);
      setAmount("");
    } catch (err) {
      setProcessingOpen(false);
      setError(getApiErrorMessage(err));
      setFailedOpen(true);
    }
  }

  return (
    <section className="mt-6">
      <div className="rounded-2xl border border-gray-200 bg-white p-4">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[18px] font-semibold">cNGN Liquidity Pool</div>
            <div className="mt-1 text-[13px] text-gray-600">Supply cNGN to earn interest when borrowers draw liquidity.</div>
          </div>
          <Image src="/assets/cngn.svg" alt="cNGN" width={36} height={36} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <div className="mb-1 flex items-center gap-1.5">
              <div className="text-[12px] font-medium text-gray-600">Total supplied</div>
              <InfoTooltip content="The total amount of cNGN supplied to the pool by all users." />
            </div>
            <div className="text-[28px] font-semibold tracking-tight text-gray-900">
              {metricsLoading ? "—" : `${formatNumber(totalSupplied)} cNGN`}
            </div>
          </div>
          <div>
            <div className="mb-1 flex items-center gap-1.5">
              <div className="text-[12px] font-medium text-gray-600">Total borrowed</div>
              <InfoTooltip content="The total amount of cNGN currently borrowed from the pool." />
            </div>
            <div className="text-[28px] font-semibold tracking-tight text-gray-900">
              {metricsLoading ? "—" : `${formatNumber(borrowed)} cNGN`}
            </div>
          </div>
          <div>
            <div className="mb-1 flex items-center gap-1.5">
              <div className="text-[12px] font-medium text-gray-600">Current APR</div>
              <InfoTooltip content="Annual Percentage Rate: The current annual interest rate you'll earn on your supplied cNGN." />
            </div>
            <div className="text-[28px] font-semibold tracking-tight text-gray-900">
              {interestRateLoading || !interestRateData ? "—" : `${apr.toFixed(2)}%`}
            </div>
          </div>
        </div>
        <div className="mt-4 rounded-xl border border-gray-100 p-3">
          <div className="flex items-center justify-between">
            <div className="text-[14px] text-gray-600">Your supplied</div>
            <div className="text-[16px] font-semibold">
              {vaultSharesLoading ? "—" : `${formatNumber(userSupply)} cNGN`}
            </div>
          </div>
          <div className="mt-2 flex items-center justify-between">
            <div className="text-[12px] text-gray-600">Estimated earned</div>
            <div className="text-[14px] font-semibold">
              {vaultSharesLoading ? "—" : `${formatNumber(lpEarned)} cNGN`}
            </div>
          </div>
          {vaultSharesData?.data?.poolShare && (
            <div className="mt-1 text-[12px] text-gray-500">Pool share: {parseFloat(vaultSharesData.data.poolShare).toFixed(2)}%</div>
          )}
        </div>
        <div className="mt-4 flex items-center gap-2">
          <button type="button" className="w-1/2 rounded-[14px] bg-[#2200FF] px-4 py-3 text-[14px] font-medium text-white cursor-pointer" onClick={() => openFlow("supply")}>Supply</button>
          <button type="button" className="w-1/2 rounded-[14px] bg-gray-100 px-4 py-3 text-[14px] font-medium cursor-pointer" onClick={() => openFlow("withdraw")}>Withdraw</button>
        </div>
      </div>

      <Modal open={!!editOpen} onClose={() => { setEditOpen(false); setError(null); }}>
        <div className="space-y-4">
          <div className="text-[18px] font-semibold">{isSupply ? "Supply" : "Withdraw cNGN"}</div>

          {isSupply && supplyCurrency === "NGN" && (
            <div className="text-[12px] text-gray-600">We'll show a virtual account for your transfer.</div>
          )}

          <CustomInput
            value={amount}
            onChange={setAmount}
            tokenLabel={isSupply ? supplyCurrency : "cNGN"}
            tokenIconSrc={isSupply && supplyCurrency === "NGN" ? "/fiat/ngn.svg" : "/assets/cngn.svg"}
            onDropdownClick={isSupply ? () => setCurrencyModalOpen(true) : undefined}
            invalid={invalid}
          />
          {isSupply && supplyCurrency === "cNGN" && (
            <div className="mt-1 text-[12px] text-gray-600">Available: {formatNumber(cngnWalletBalance)} cNGN</div>
          )}
          {isWithdraw && (
            <div className="mt-1 text-[12px] text-gray-600">Available: {formatNumber(userSupply)} cNGN</div>
          )}
          {error && (
            <div className="mt-2 rounded-lg bg-red-50 p-3 text-[13px] text-red-700">{error}</div>
          )}
          <div className="flex items-center gap-2 pt-2">
            <button 
              type="button" 
              className={`w-1/2 rounded-[20px] bg-gray-200 px-4 py-3 text-[14px] font-medium cursor-pointer ${
                (isSupply && supplyCurrency === "NGN" && earnWithNgnMutation.isPending) || 
                (isWithdraw && withdrawMutation.isPending) 
                  ? "opacity-50 cursor-not-allowed" 
                  : ""
              }`}
              disabled={
                (isSupply && supplyCurrency === "NGN" && earnWithNgnMutation.isPending) ||
                (isWithdraw && withdrawMutation.isPending)
              }
              onClick={() => { 
                if (!((isSupply && supplyCurrency === "NGN" && earnWithNgnMutation.isPending) || (isWithdraw && withdrawMutation.isPending))) {
                  setEditOpen(false); 
                  setError(null); 
                }
              }}
            >
              Cancel
            </button>
            <button 
              type="button" 
              disabled={
                invalid ||
                !amount ||
                (isSupply
                  ? (supplyCurrency === "NGN" ? earnWithNgnMutation.isPending : depositMutation.isPending)
                  : withdrawMutation.isPending)
              } 
              className={`w-1/2 rounded-[20px] px-4 py-3 text-[14px] font-medium text-white cursor-pointer ${
                (!invalid && amount && !(isSupply ? (supplyCurrency === "NGN" ? earnWithNgnMutation.isPending : depositMutation.isPending) : withdrawMutation.isPending)) 
                  ? "bg-[#2200FF]" 
                  : "bg-gray-400 opacity-60 cursor-not-allowed"
              }`} 
              onClick={handleConfirm}
            >
              {isSupply 
                ? (supplyCurrency === "NGN" 
                    ? (earnWithNgnMutation.isPending ? "Processing..." : "Continue")
                    : (depositMutation.isPending ? "Processing..." : "Supply"))
                : (withdrawMutation.isPending ? "Processing..." : "Withdraw")
              }
            </button>
          </div>
        </div>
      </Modal>

      {/* Currency selection modal for supply */}
      {isSupply && (
        <Modal open={currencyModalOpen} onClose={() => setCurrencyModalOpen(false)}>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-[18px] font-semibold">Select currency</div>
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
                  setSupplyCurrency("cNGN");
                  setCurrencyModalOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-[16px] border p-4 text-left ${
                  supplyCurrency === "cNGN" ? "border-[#2200FF] bg-[#2200FF]/5" : "border-gray-200 bg-white hover:bg-gray-50"
                }`}
              >
                <Image src="/assets/cngn.svg" alt="cNGN" width={40} height={40} />
                <div className="flex-1">
                  <div className="text-[16px] font-semibold">cNGN</div>
                  <div className="text-[12px] text-gray-500">Deposit cNGN directly from your wallet</div>
                </div>
                {supplyCurrency === "cNGN" && (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-[#2200FF]">
                    <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSupplyCurrency("NGN");
                  setCurrencyModalOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-[16px] border p-4 text-left ${
                  supplyCurrency === "NGN" ? "border-[#2200FF] bg-[#2200FF]/5" : "border-gray-200 bg-white hover:bg-gray-50"
                }`}
              >
                <Image src="/fiat/ngn.svg" alt="NGN" width={40} height={40} />
                <div className="flex-1">
                  <div className="text-[16px] font-semibold">NGN</div>
                  <div className="text-[12px] text-gray-500">Deposit NGN via bank transfer</div>
                </div>
                {supplyCurrency === "NGN" && (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-[#2200FF]">
                    <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Virtual account modal for NGN deposit */}
      <RepayModal
        open={virtualAccountOpen && depositAccount !== null}
        onClose={() => {
          setVirtualAccountOpen(false);
          setAmount("");
          setDepositAccount(null);
          setError(null);
        }}
        amount={amtNum > 0 ? formatNaira(amtNum) : ""}
        accountNumber={depositAccount?.accountNumber || ""}
        bankName={depositAccount?.bankName || ""}
        accountName={depositAccount?.accountName || ""}
        seconds={30 * 60}
        title="Deposit to earn"
        description={
          <>
            Send <span className="font-extrabold text-[18px] text-gray-900">{amtNum > 0 ? formatNaira(amtNum) : "money"}</span> from your bank app to the account details below to deposit to the liquidity pool.
          </>
        }
        cancelDialogTitle="Cancel deposit?"
        cancelDialogMessage="You can resume anytime. The account details will remain valid until the timer expires."
        onConfirmSent={() => {
          setVirtualAccountOpen(false);
          setConfirmingOpen(true);
        }}
        onCancelConfirmed={() => {
          setVirtualAccountOpen(false);
          setAmount("");
          setDepositAccount(null);
          setError(null);
        }}
      />

      {/* Confirming modal for NGN deposit */}
      <RepayConfirmingModal
        open={confirmingOpen}
        onClose={() => {
          setConfirmingOpen(false);
          setAmount("");
          setDepositAccount(null);
          setError(null);
        }}
        amount={amtNum > 0 ? formatNaira(amtNum) : ""}
        showCompleted={true}
      />

      <TxConfirmModal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={isSupply ? "Confirm supply" : "Confirm withdraw"}
        iconSrc="/assets/cngn.svg"
        rows={[
          { label: isSupply ? "Supply amount" : "Withdraw amount", value: `${formatNumber(amtNum || 0)} cNGN` },
          { label: "Current APR", value: interestRateLoading || !interestRateData ? "—" : `${apr.toFixed(2)}%` },
        ]}
        confirmLabel={isSupply ? "Supply" : "Withdraw"}
        onConfirm={isSupply ? handleConfirmCngnDeposit : handleConfirmWithdraw}
      />
      <ProcessingModal open={processingOpen} onClose={() => setProcessingOpen(false)} title={isSupply ? "Supplying…" : "Withdrawing…"} />
      <TxSuccessModal open={successOpen} onClose={() => { setSuccessOpen(false); setAmount(""); }} message={<span>Done. {isSupply ? "Supply" : "Withdraw"} confirmed.</span>} />
      <TxFailedModal open={failedOpen} onClose={() => setFailedOpen(false)} onRetry={() => { setFailedOpen(false); setConfirmOpen(true); }} />
    </section>
  );
}

function MoneyMarketComingSoon() {
  return (
    <section className="mt-6">
      <div className="rounded-2xl border border-gray-200 bg-white p-4 opacity-70">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[18px] font-semibold">Local Money Market</div>
            <div className="mt-1 text-[13px] text-gray-600">Deposit cNGN and earn fixed yield with a minimum 31-day lock.</div>
          </div>
          <Image src="/assets/cngn.svg" alt="cNGN" width={36} height={36} />
        </div>
        <div className="mt-6 flex flex-col items-center justify-center py-8 text-center">
          <div className="text-[16px] font-semibold text-gray-700">Coming soon</div>
          <div className="mt-2 text-[13px] text-gray-600">This feature is under active development. Check back soon.</div>
        </div>
      </div>
    </section>
  );
}

function MoneyMarketCard() {
  const FIXED_APR = 20.25; // % p.a.
  const MONTHLY_RATE = 1.6875; // % per 31+ days

  type Position = { principal: number; depositedAt: number; autoReinvest: boolean };
  const [positions, setPositions] = React.useState<Position[]>([]);
  const [amount, setAmount] = React.useState<string>("");
  const amtNum = parseFloat(amount || "0");
  const now = Date.now();

  // Overview totals
  const totalPrincipal = React.useMemo(() => positions.reduce((t, p) => t + p.principal, 0), [positions]);
  const totalAccrued = React.useMemo(() => positions.reduce((t, p) => t + computeAccrued(p.principal, p.depositedAt, FIXED_APR), 0), [positions]);

  // Modals state
  const [depositOpen, setDepositOpen] = React.useState(false);
  const [withdrawIdx, setWithdrawIdx] = React.useState<number | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [processingOpen, setProcessingOpen] = React.useState(false);
  const [successOpen, setSuccessOpen] = React.useState(false);
  const [failedOpen, setFailedOpen] = React.useState(false);

  // Validation
  const isDeposit = withdrawIdx === null;
  const isWithdraw = withdrawIdx !== null;
  const invalid = React.useMemo(() => {
    if (amount === "") return false;
    if (amtNum <= 0) return true;
    if (isWithdraw) {
      const p = withdrawIdx !== null ? positions[withdrawIdx] : undefined;
      if (!p) return true;
      if (amtNum > p.principal) return true;
      const locked = isLocked(p.depositedAt, now);
      if (locked) return true;
    }
    return false;
  }, [amount, amtNum, isWithdraw, withdrawIdx, positions, now]);

  function openDeposit() {
    setAmount("");
    setWithdrawIdx(null);
    setDepositOpen(true);
  }
  function openWithdraw(idx: number) {
    setAmount("");
    setWithdrawIdx(idx);
    setDepositOpen(true);
  }

  function handleConfirm() {
    setConfirmOpen(false);
    setProcessingOpen(true);
    window.setTimeout(() => {
      setProcessingOpen(false);
      const ok = Math.random() > 0.12;
      if (ok) {
        if (isDeposit) {
          setPositions(prev => [...prev, { principal: amtNum, depositedAt: Date.now(), autoReinvest: false }]);
        } else if (isWithdraw && withdrawIdx !== null) {
          setPositions(prev => {
            const copy = prev.slice();
            const p = copy[withdrawIdx];
            if (!p) return prev;
            const remaining = Math.max(0, p.principal - amtNum);
            if (remaining === 0) {
              copy.splice(withdrawIdx, 1);
            } else {
              copy[withdrawIdx] = { ...p, principal: remaining };
            }
            return copy;
          });
        }
        setSuccessOpen(true);
        setDepositOpen(false);
      } else {
        setFailedOpen(true);
      }
    }, 1200);
  }

  return (
    <section className="mt-6">
      <div className="rounded-2xl border border-gray-200 bg-white p-4">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[18px] font-semibold">Local Money Market</div>
            <div className="mt-1 text-[13px] text-gray-600">Deposit cNGN and earn fixed yield with a minimum 31-day lock.</div>
          </div>
          <Image src="/assets/cngn.svg" alt="cNGN" width={36} height={36} />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <BalanceRow label="Fixed APR" amount={`${FIXED_APR.toFixed(2)}% p.a.`} showToggle={false} />
          <BalanceRow label="Monthly rate" amount={`${MONTHLY_RATE.toFixed(4)}%`} showToggle={false} />
          <BalanceRow label="Total principal" amount={`${formatNumber(totalPrincipal)} cNGN`} showToggle={false} />
          <BalanceRow label="Total accrued" amount={`${formatNumber(totalAccrued)} cNGN`} showToggle={false} />
        </div>

        {/* Positions list */}
        <div className="mt-4 space-y-3">
          {positions.length === 0 ? (
            <div className="rounded-xl border border-gray-100 p-3 text-[13px] text-gray-600">No active positions. Deposit to start a new position (31-day minimum lock).</div>
          ) : (
            positions.map((p, idx) => {
              const locked = isLocked(p.depositedAt, now);
              const daysToUnlock = getDaysToUnlock(p.depositedAt, now);
              const progressPct = getProgressPct(p.depositedAt, now);
              const unlockAt = p.depositedAt + 31 * 24 * 3600 * 1000;
              const unlockYield = p.principal * (MONTHLY_RATE / 100);
              const unlockTotal = p.principal + unlockYield;
              const accrued = computeAccrued(p.principal, p.depositedAt, FIXED_APR);
              return (
                <div key={`pos-${idx}`} className="rounded-xl border border-gray-100 p-3">
                  <div className="flex items-center justify-between">
                    <div className="text-[12px] text-gray-600">Position • {formatDate(new Date(p.depositedAt))}</div>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${locked ? "bg-yellow-100 text-yellow-700" : "bg-emerald-100 text-emerald-700"}`}>{locked ? `${daysToUnlock} days` : "Ready"}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[13px]">
                    <div className="text-gray-600">Principal</div>
                    <div className="font-semibold">{formatNumber(p.principal)} cNGN</div>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[13px]">
                    <div className="text-gray-600">Accrued</div>
                    <div className="font-semibold">{formatNumber(accrued)} cNGN</div>
                  </div>
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px] text-gray-600">
                      <span>Lock progress</span>
                      <span>{progressPct}%</span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-gray-200"><div className="h-full rounded-full bg-[#2200FF]" style={{ width: `${progressPct}%` }} /></div>
                    <div className="mt-1 text-[11px] text-gray-500">{Math.min(31, Math.max(0, Math.floor((now - p.depositedAt) / (24 * 3600 * 1000))))} / 31 days</div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 text-[12px]">
                    <div className="rounded-lg border border-gray-100 p-2">
                      <div className="text-gray-600">Unlock date</div>
                      <div className="mt-1 text-[13px] font-semibold">{formatDate(new Date(unlockAt))}</div>
                    </div>
                    <div className="rounded-lg border border-gray-100 p-2">
                      <div className="text-gray-600">Unlock amount (yield)</div>
                      <div className="mt-1 text-[13px] font-semibold">{formatNumber(unlockYield)} cNGN</div>
                    </div>
                    <div className="rounded-lg border border-gray-100 p-2">
                      <div className="text-gray-600">Total at unlock</div>
                      <div className="mt-1 text-[13px] font-semibold">{formatNumber(unlockTotal)} cNGN</div>
                    </div>
                    <div className="rounded-lg border border-gray-100 p-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-gray-600">Auto reinvest</div>
                          <div className="mt-1 text-[11px] text-gray-500">{p.autoReinvest ? "Enabled" : "Disabled"}</div>
                        </div>
                        <button type="button" onClick={() => setPositions(prev => { const copy = prev.slice(); copy[idx] = { ...copy[idx], autoReinvest: !copy[idx].autoReinvest }; return copy; })} className={`inline-flex h-6 w-11 items-center rounded-full ${p.autoReinvest ? "bg-[#2200FF]" : "bg-gray-300"}`}>
                          <span className={`ml-0.5 inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${p.autoReinvest ? "translate-x-5" : "translate-x-0"}`} />
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <button type="button" className={`w-1/2 rounded-[14px] bg-gray-100 px-4 py-3 text-[14px] font-medium ${locked || p.principal <= 0 ? "text-gray-500" : ""}`} disabled={locked || p.principal <= 0} onClick={() => openWithdraw(idx)}>Withdraw</button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="mt-4 flex items-center gap-2">
          <button type="button" className="w-full rounded-[14px] bg-[#2200FF] px-4 py-3 text-[14px] font-medium text-white cursor-pointer" onClick={openDeposit}>Deposit</button>
        </div>
      </div>

      {/* Shared modal for deposit or withdraw (determined by withdrawIdx) */}
      <Modal open={depositOpen} onClose={() => setDepositOpen(false)}>
        <div className="space-y-4">
          <div className="text-[18px] font-semibold">{isDeposit ? "Deposit cNGN" : "Withdraw cNGN"}</div>
          <CustomInput value={amount} onChange={setAmount} tokenLabel="cNGN" tokenIconSrc="/assets/cngn.svg" invalid={invalid} />
          {isDeposit ? (
            <div className="mt-1 text-[12px] text-gray-600">Minimum lock: 31 days to earn 1.6875% monthly.</div>
          ) : (
            <div className="mt-1 text-[12px] text-gray-600">Available: {withdrawIdx !== null ? formatNumber(positions[withdrawIdx]?.principal ?? 0) : 0} cNGN</div>
          )}
          <div className="flex items-center justify-end gap-2">
            <button type="button" className="rounded-[14px] bg-gray-200 px-4 py-2 text-[14px]" onClick={() => setDepositOpen(false)}>Cancel</button>
            <button type="button" disabled={invalid || !amount} className={`rounded-[14px] px-4 py-2 text-[14px] font-medium ${(!invalid && amount) ? "bg-[#2200FF] text-white" : "bg-gray-200 text-gray-500"}`} onClick={() => setConfirmOpen(true)}>{isDeposit ? "Deposit" : "Withdraw"}</button>
          </div>
        </div>
      </Modal>

      <TxConfirmModal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={isDeposit ? "Confirm deposit" : "Confirm withdraw"}
        iconSrc="/assets/cngn.svg"
        rows={[{ label: isDeposit ? "Deposit amount" : "Withdraw amount", value: `${formatNumber(amtNum || 0)} cNGN` }, { label: "Fixed APR", value: `${FIXED_APR.toFixed(2)}% p.a.` }]}
        confirmLabel={isDeposit ? "Deposit" : "Withdraw"}
        onConfirm={handleConfirm}
      />
      <ProcessingModal open={processingOpen} onClose={() => setProcessingOpen(false)} title={isDeposit ? "Depositing…" : "Withdrawing…"} />
      <TxSuccessModal open={successOpen} onClose={() => setSuccessOpen(false)} message={<span>Done. {isDeposit ? "Deposit" : "Withdraw"} confirmed.</span>} />
      <TxFailedModal open={failedOpen} onClose={() => setFailedOpen(false)} onRetry={() => { setFailedOpen(false); setConfirmOpen(true); }} />
    </section>
  );
}

function formatNumber(n: number) {
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n);
}

function formatDate(d: Date) {
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

// Helpers for Money Market
function isLocked(depositedAt: number, now: number) {
  return now - depositedAt < 31 * 24 * 3600 * 1000;
}
function getDaysToUnlock(depositedAt: number, now: number) {
  const ms = 31 * 24 * 3600 * 1000 - (now - depositedAt);
  return Math.max(0, Math.ceil(ms / (24 * 3600 * 1000)));
}
function getProgressPct(depositedAt: number, now: number) {
  const pct = Math.floor(((now - depositedAt) / (31 * 24 * 3600 * 1000)) * 100);
  return Math.max(0, Math.min(100, pct));
}
function computeAccrued(principal: number, depositedAt: number, fixedApr: number) {
  const now = Date.now();
  const daysHeld = Math.floor((now - depositedAt) / (24 * 3600 * 1000));
  const d = Math.max(0, daysHeld - 31);
  const dailyRate = fixedApr / 100 / 365;
  return principal * dailyRate * d;
}
