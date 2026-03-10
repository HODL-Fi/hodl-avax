"use client";

import React from "react";
import Image from "next/image";
import Modal from "@/components/ui/Modal";
import { formatTransactionRemarkForUsers } from "@/utils/transactions/formatRemark";

type TxLike = {
  id: string;
  transactionType: "DEPOSIT" | "WITHDRAW" | string;
  remark: string;
  transactionHash: string;
  amount: string | number;
  status: "SUCCESS" | "PENDING" | "FAILED" | string;
  walletType: string;
  createdAt?: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  mode: "deposit" | "withdraw";
  tx: TxLike | null;
  amountLabel: string; // already formatted in human units
  tokenSymbol: string;
  tokenDecimals: number;
  tokenAddress?: string;
  tokenIconSrc?: string;
};

function StatusBadge({ status }: { status: string }) {
  const s = String(status || "").toLowerCase();
  const cls =
    s === "success"
      ? "bg-emerald-100 text-emerald-700"
      : s === "pending"
        ? "bg-yellow-100 text-yellow-700"
        : "bg-red-100 text-red-700";
  return (
    <span className={`inline-flex items-center rounded-full px-3 py-1 text-[12px] font-semibold ${cls}`}>
      {s === "success" ? "Success" : s === "pending" ? "Pending" : "Failed"}
    </span>
  );
}

function Row({ left, right }: { left: string; right: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="text-[14px] font-medium text-gray-600">{left}</div>
      <div className="min-w-0 max-w-[65%] text-right text-[14px] font-semibold text-gray-900 whitespace-pre-line break-words">
        {right}
      </div>
    </div>
  );
}

export default function VaultTxReceiptModal({
  open,
  onClose,
  mode,
  tx,
  amountLabel,
  tokenSymbol,
  tokenDecimals,
  tokenAddress,
  tokenIconSrc,
}: Props) {
  if (!tx) return <Modal open={open} onClose={onClose}><div /></Modal>;

  const date = tx.createdAt ? new Date(tx.createdAt) : null;
  const dateStr = date ? date.toLocaleString("en-US", { year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";

  // Normalize amount by dividing by token decimals
  const rawAmount = Number.isFinite(Number(tx.amount)) ? Number(tx.amount) : 0;
  const decimals = tokenDecimals ?? 18;
  const normalizedAmount = rawAmount / (10 ** decimals);

  const parsedForRemark = {
    id: tx.id,
    type: mode,
    status: String(tx.status || "").toLowerCase() as any,
    amount: String(tx.amount ?? ""),
    normalizedAmount,
    tokenAddress: tokenAddress ?? null,
    tokenSymbol: tokenSymbol ?? null,
    tokenDecimals: decimals,
    transactionHash: String(tx.transactionHash ?? ""),
    walletType: String(tx.walletType ?? ""),
    createdAt: tx.createdAt ?? "",
    updatedAt: tx.createdAt ?? "",
    remark: String(tx.remark ?? ""),
  } as any;

  return (
    <Modal open={open} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-start justify-between">
          <div className="text-[18px] font-semibold">Receipt</div>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-full p-2 text-gray-600 hover:bg-gray-100 cursor-pointer">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="rounded-[16px] border border-gray-200 bg-white p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[14px] font-medium text-gray-600">{mode === "deposit" ? "Deposit" : "Withdraw"}</div>
              <div className="mt-1 flex items-center gap-2 text-[20px] font-extrabold text-gray-900">
                {tokenIconSrc ? <Image src={tokenIconSrc} alt="Token" width={22} height={22} className="h-6 w-6 rounded-full" /> : null}
                <span>{amountLabel} {tokenSymbol}</span>
              </div>
            </div>
            <StatusBadge status={tx.status} />
          </div>

          <div className="mt-4 space-y-3">
            <Row left="Transaction ID" right={tx.id} />
            <Row left="Network" right={tx.walletType} />
            <Row left="Date" right={dateStr} />
            <Row left="Remark" right={formatTransactionRemarkForUsers(parsedForRemark)} />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button type="button" className="w-full rounded-[14px] bg-[#2200FF] px-4 py-3 text-[14px] font-medium text-white cursor-pointer" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
}

