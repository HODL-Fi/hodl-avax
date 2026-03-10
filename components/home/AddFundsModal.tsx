"use client";
import React, { useState } from "react";
import Modal from "@/components/ui/Modal";
import Image from "next/image";
import { useRouter } from "next/navigation";
import RepayModal from "@/components/repay/RepayModal";
import RepayConfirmingModal from "@/components/repay/RepayConfirmingModal";
import CustomInput from "@/components/inputs/CustomInput";
import { useInitiateOnramp, type DepositAccount } from "@/hooks/onramp/useInitiateOnramp";
import { getApiErrorMessage } from "@/utils/api/errorMessages";

export default function AddFundsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [currencyAmountModalOpen, setCurrencyAmountModalOpen] = useState(false);
  const [virtualAccountOpen, setVirtualAccountOpen] = useState(false);
  const [confirmingOpen, setConfirmingOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [depositAccount, setDepositAccount] = useState<DepositAccount | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  const { mutateAsync: initiateOnramp, isPending: isInitiating } = useInitiateOnramp();

  function formatNaira(n: number) {
    return `₦${new Intl.NumberFormat("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;
  }

  const amountNumeric = React.useMemo(() => {
    const sanitized = amount.replace(/,/g, "");
    const num = parseFloat(sanitized);
    return Number.isFinite(num) && num > 0 ? num : 0;
  }, [amount]);

  const canContinue = amountNumeric > 0 && !isInitiating;

  const handleContinue = async () => {
    if (!canContinue) return;
    
    setError(null);
    
    try {
      const amountString = amountNumeric.toString();
      const response = await initiateOnramp({
        amount: amountString,
        network: "base",
      });
      
      if (response.data?.depositAccount) {
        setDepositAccount(response.data.depositAccount);
        setCurrencyAmountModalOpen(false);
        setVirtualAccountOpen(true);
      } else {
        setError("Failed to get account details. Please try again.");
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <>
    <Modal open={open} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-start justify-between">
          <div className="text-[18px] font-semibold">Add funds</div>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-full p-2 text-gray-600 hover:bg-gray-100 cursor-pointer">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
          </button>
        </div>

        <div className="divide-y divide-gray-100 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => { onClose(); setCurrencyAmountModalOpen(true); }}
              className="flex w-full items-center gap-3 bg-white px-3 py-3 text-left hover:bg-gray-50"
            >
              <Image src="/icons/bank.svg" alt="Bank" width={22} height={22} />
              <div className="flex-1">
                <div className="text-[14px] font-medium">Virtual Account</div>
                <div className="text-[12px] text-gray-600">Credit your wallet from your bank account</div>
              </div>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
            </button>

          <button
            type="button"
            onClick={() => { onClose(); router.push("/wallet/receive"); }}
            className="flex w-full items-center gap-3 bg-white px-3 py-3 text-left hover:bg-gray-50"
          >
            <Image src="/icons/arrow-down-left.svg" alt="Crypto" width={22} height={22} />
            <div className="flex-1">
              <div className="text-[14px] font-medium">Deposit crypto</div>
              <div className="text-[12px] text-gray-600">Send tokens to your wallet address</div>
            </div>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
          </button>

          <div className="flex w-full items-center gap-3 bg-white px-3 py-3 opacity-70">
            <Image src="/icons/credit-card.svg" alt="Card" width={22} height={22} />
            <div className="flex-1">
              <div className="text-[14px] font-medium">Card (coming soon)</div>
              <div className="text-[12px] text-gray-600">Top up with debit or credit card</div>
            </div>
            <span className="rounded-full bg-gray-100 px-2 py-1 text-[10px] uppercase tracking-wide text-gray-600">Soon</span>
            </div>
          </div>
        </div>
        </Modal>

      {/* Currency and Amount Selection Modal */}
      <Modal open={currencyAmountModalOpen} onClose={() => {
        if (!isInitiating) {
          setCurrencyAmountModalOpen(false);
          setError(null);
        }
      }}>
        <div className="space-y-4">
          <div className="flex items-start justify-between">
            <div className="text-[18px] font-semibold">Add funds</div>
            <button
              type="button"
              aria-label="Close"
              onClick={() => {
                if (!isInitiating) {
                  setCurrencyAmountModalOpen(false);
                  setError(null);
                }
              }}
              disabled={isInitiating}
              className={`rounded-full p-2 text-gray-600 hover:bg-gray-100 cursor-pointer ${
                isInitiating ? "opacity-50 cursor-not-allowed" : ""
              }`}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div className="space-y-4">
            {/* Currency Selection */}
            <div>
              <div className="mb-2 text-[14px] font-medium text-gray-700">Currency</div>
              <div className="rounded-[16px] border border-gray-200 bg-white p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white border border-gray-200">
                    <Image src="/fiat/ngn.svg" alt="NGN" width={24} height={24} />
                  </div>
            <div className="flex-1">
                    <div className="text-[16px] font-semibold">NGN</div>
                    <div className="text-[12px] text-gray-500">Nigerian Naira</div>
                  </div>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-[#2200FF]">
                    <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              </div>
            </div>

            {/* Amount Input */}
            <div>
              <div className="mb-2 text-[14px] font-medium text-gray-700">Amount</div>
              <CustomInput
                value={amount}
                onChange={(val) => {
                  setAmount(val);
                  setError(null); // Clear error when user types
                }}
                placeholder="0"
                tokenLabel="NGN"
                tokenIconSrc="/fiat/ngn.svg"
                disabled={isInitiating}
              />
            </div>

            {/* Error Message */}
            {error && (
              <div className="rounded-[12px] bg-red-50 border border-red-200 p-3">
                <p className="text-[13px] text-red-600">{error}</p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              className={`w-1/2 rounded-[20px] bg-gray-200 px-4 py-3 text-[14px] font-medium cursor-pointer ${
                isInitiating ? "opacity-50 cursor-not-allowed" : ""
              }`}
              disabled={isInitiating}
              onClick={() => {
                if (!isInitiating) {
                  setCurrencyAmountModalOpen(false);
                  setError(null);
                }
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className={`w-1/2 rounded-[20px] px-4 py-3 text-[14px] font-medium text-white cursor-pointer ${
                canContinue ? "bg-[#2200FF]" : "bg-gray-400 opacity-60 cursor-not-allowed"
              }`}
              disabled={!canContinue}
              onClick={handleContinue}
            >
              {isInitiating ? "Processing..." : "Continue"}
            </button>
        </div>
      </div>
    </Modal>

      <RepayModal
        open={virtualAccountOpen && depositAccount !== null}
        onClose={() => {
          setVirtualAccountOpen(false);
          setAmount("");
          setDepositAccount(null);
          setError(null);
        }}
        amount={amountNumeric > 0 ? formatNaira(amountNumeric) : ""}
        accountNumber={depositAccount?.accountNumber || ""}
        bankName={depositAccount?.bankName || ""}
        accountName={depositAccount?.accountName || ""}
        seconds={30 * 60}
        title="Virtual Account"
        description={
          <>
            Send <span className="font-extrabold text-[18px] text-gray-900">{amountNumeric > 0 ? formatNaira(amountNumeric) : "money"}</span> from your bank app to the account details below to credit your wallet.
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

      <RepayConfirmingModal
        open={confirmingOpen}
        onClose={() => {
          setConfirmingOpen(false);
          setAmount("");
          setDepositAccount(null);
          setError(null);
        }}
        amount={amountNumeric > 0 ? formatNaira(amountNumeric) : ""}
        isTokenPayment={false}
        showCompleted={true}
      />
    </>
  );
}


