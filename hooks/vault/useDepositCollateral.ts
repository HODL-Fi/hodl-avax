import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postFetch } from "@/utils/api/fetch";
import { refreshAccessTokenForOnchain } from "@/utils/auth/privyToken";
import { usePrivySigners } from "@/hooks/auth/usePrivySigners";

export interface DepositColResponse {
  id: string;
  transactionHash: string;
  walletType: string;
  transactionType: string;
  amount: number;
  remark: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface DepositColError {
  error: string;
  message: string;
  details: {
    name: string;
    args: Record<string, unknown>;
  };
  statusCode: number;
}

export type DepositColRequest = {
  tokenAddress: string;
  amount: string;
  chainId: string;
};

// Create a function that can be called with ensureSignersPresent
const createDepositCollateralFn = (ensureSignersPresent: () => Promise<boolean>) => {
  return async (payload: DepositColRequest): Promise<DepositColResponse> => {
    // Ensure signers are present before onchain operation
    // This is critical for authorization signatures
    const signersPresent = await ensureSignersPresent();
    if (!signersPresent) {
      console.warn("[DepositCollateral] Signers may not be present. Operation may fail with authorization signature error.");
    }
    
    // Refresh token proactively before onchain operation
    const token = await refreshAccessTokenForOnchain();
    
    const res = await postFetch<DepositColResponse, DepositColRequest>(
      "/lending/deposit-collateral",
      payload
    );

    return res.data; // backend wraps response under `data`
  };
};

export const useDepositCollateral = () => {
  const queryClient = useQueryClient();
  const { ensureSignersPresent } = usePrivySigners();

  return useMutation<DepositColResponse, DepositColError, DepositColRequest>({
    mutationFn: createDepositCollateralFn(ensureSignersPresent),
    onSuccess: (_data, variables) => {
      // Invalidate vault-related queries so balances, positions, and health refresh
      // Use exact: false to match queries with additional chain parameters
      queryClient.invalidateQueries({ queryKey: ["collateral_positions"], exact: false });
      queryClient.invalidateQueries({ queryKey: ["account_value"], exact: false });
      queryClient.invalidateQueries({ queryKey: ["health_factors"], exact: false });
      // Transaction history (receipt page reads from tx_history)
      queryClient.invalidateQueries({ queryKey: ["tx_history"] });
      // Wallet balances: only invalidate the affected chain + any "all chains" wallet query
      if (variables?.chainId) {
        queryClient.invalidateQueries({ queryKey: ["wallet_balance", variables.chainId] });
      }
      queryClient.invalidateQueries({ queryKey: ["wallet_balance", "all"], exact: false });
      queryClient.invalidateQueries({ queryKey: ["wallet_balance"], exact: false });
    },
  });
};