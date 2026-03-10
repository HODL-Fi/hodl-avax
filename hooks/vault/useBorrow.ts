/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postFetch } from "@/utils/api/fetch";
import { refreshAccessTokenForOnchain } from "@/utils/auth/privyToken";
import { usePrivySigners } from "@/hooks/auth/usePrivySigners";

export type BorrowRequest = {
  tokenAddress: string;
  amount: string;
  chainId: string;
  tenureSeconds: number;
  collaterals: string[];
  offramp: boolean;
  currency?: string; // base on offramp choice
  institutionId?: string; // base on offramp choice
};

export interface BorrowSuccessResponse {
  id: string;
  transactionHash: string;
  walletType: string;
  transactionType: string;
  transactionNo?: string; // base on offramp choice
  collateralAsset: string[];
  receiver?: {
    name: string;
    accountNumber: string;
    bankName: string;
  }; // base on offramp choice
  user: {
    id: string;
  };
  amount: number;
  remark: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface BorrowErrorResponse {
  error: string;
  message: string;
  details: {
    name: string;
    args: Record<string, any>;
  };
  statusCode: number;
}

// Create a function that can be called with ensureSignersPresent
const createBorrowFn = (ensureSignersPresent: () => Promise<boolean>) => {
  return async (payload: BorrowRequest): Promise<BorrowSuccessResponse> => {
    // Ensure signers are present before onchain operation
    // This is critical for authorization signatures
    const signersPresent = await ensureSignersPresent();
    if (!signersPresent) {
      console.warn("[Borrow] Signers may not be present. Operation may fail with authorization signature error.");
    }
    
    // Refresh token proactively before onchain operation
    const token = await refreshAccessTokenForOnchain();
    
    const res = await postFetch<BorrowSuccessResponse, BorrowRequest>("/lending/borrow", payload);
    return res.data;
  };
};

export const useBorrow = () => {
  const queryClient = useQueryClient();
  const { ensureSignersPresent } = usePrivySigners();

  return useMutation<BorrowSuccessResponse, BorrowErrorResponse, BorrowRequest>({
    mutationFn: createBorrowFn(ensureSignersPresent),
    onSuccess: (_data, variables) => {
      // Borrow affects: active loans, account value/debt, health, tx history, and balances.
      // Use exact: false to match queries with additional chain parameters
      queryClient.invalidateQueries({ queryKey: ["active_loan_positions"], exact: false });
      queryClient.invalidateQueries({ queryKey: ["collateral_positions"], exact: false });
      queryClient.invalidateQueries({ queryKey: ["account_value"], exact: false });
      queryClient.invalidateQueries({ queryKey: ["health_factors"], exact: false });
      queryClient.invalidateQueries({ queryKey: ["tx_history"] });

      if (variables?.chainId) {
        queryClient.invalidateQueries({ queryKey: ["wallet_balance", variables.chainId] });
      }
      queryClient.invalidateQueries({ queryKey: ["wallet_balance"], exact: false });
    },
  });
};