import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postFetch } from "@/utils/api/fetch";
import { refreshAccessTokenForOnchain } from "@/utils/auth/privyToken";
import { usePrivySigners } from "@/hooks/auth/usePrivySigners";

export type RepayLoanRequest = {
  tokenAddress: string;
  amount: string;
  chainId: string;
  loanId: string | number;
};

export type RepayLoanSuccessResponse = {
  id: string;
  transactionType: string;
  remark: string;
  transactionHash: string;
  sourceHash: string | null;
  sourceChain: string | null;
  sourceLoanId: string | number | null;
  targetLoanId: string | number | null;
  targetChain: string | null;
  user: { id: string };
  amount: string;
  status: string;
  walletType: string;
  createdAt: string;
  updatedAt: string;
};

// Create a function that can be called with ensureSignersPresent
const createRepayLoanFn = (ensureSignersPresent: () => Promise<boolean>) => {
  return async (payload: RepayLoanRequest): Promise<RepayLoanSuccessResponse> => {
    // Ensure signers are present before onchain operation
    // This is critical for authorization signatures
    const signersPresent = await ensureSignersPresent();
    if (!signersPresent) {
      console.warn("[RepayLoan] Signers may not be present. Operation may fail with authorization signature error.");
    }
    
    // Refresh token proactively before onchain operation
    const token = await refreshAccessTokenForOnchain();
    
    const res = await postFetch<RepayLoanSuccessResponse, RepayLoanRequest>("/lending/repay-loan", payload);
    return res.data;
  };
};

export const useRepayLoan = () => {
  const queryClient = useQueryClient();
  const { ensureSignersPresent } = usePrivySigners();

  return useMutation<RepayLoanSuccessResponse, Error, RepayLoanRequest>({
    mutationFn: createRepayLoanFn(ensureSignersPresent),
    onSuccess: (_data, variables) => {
      // Repay affects: active loans, vault positions/health, wallet balances, and user tx history
      // Use exact: false to match queries with additional chain parameters
      queryClient.invalidateQueries({ queryKey: ["active_loan_positions"], exact: false });
      queryClient.invalidateQueries({ queryKey: ["collateral_positions"], exact: false });
      queryClient.invalidateQueries({ queryKey: ["account_value"], exact: false });
      queryClient.invalidateQueries({ queryKey: ["health_factors"], exact: false });
      queryClient.invalidateQueries({ queryKey: ["tx_history"] });

      // Wallet balances: only invalidate the affected chain + any "all chains" wallet query
      if (variables?.chainId) {
        queryClient.invalidateQueries({ queryKey: ["wallet_balance", variables.chainId] });
      }
      queryClient.invalidateQueries({ queryKey: ["wallet_balance"], exact: false });
    },
  });
};