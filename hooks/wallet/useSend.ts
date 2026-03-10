import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postFetch } from "@/utils/api/fetch";
import { refreshAccessTokenForOnchain } from "@/utils/auth/privyToken";
import { usePrivySigners } from "@/hooks/auth/usePrivySigners";

export interface SendRequest {
  chainId: string;
  toAddress: string;
  tokenAddress: string;
  /**
   * Amount in smallest units (token decimals), sent as a string to avoid precision loss.
   */
  amount: string;
}

export interface SendResponse {
  id?: string;
  transactionHash?: string;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
  from?: string;
  to?: string;
  amount?: number | string;
}

export interface SendError {
  error: string;
  message: string;
  statusCode: number;
}

// Create a function that can be called with ensureSignersPresent
const createSendFn = (ensureSignersPresent: () => Promise<boolean>) => {
  return async (payload: SendRequest): Promise<SendResponse> => {
    // Ensure signers are present before onchain operation
    // This is critical for authorization signatures
    const signersPresent = await ensureSignersPresent();
    if (!signersPresent) {
      console.warn("[Send] Signers may not be present. Operation may fail with authorization signature error.");
    }
    
    // Refresh token proactively before onchain operation
    const token = await refreshAccessTokenForOnchain();
    
    const res = await postFetch<SendResponse, SendRequest>("/users/send", payload);
    return res.data ?? (res as any);
  };
};

export const useSend = () => {
  const queryClient = useQueryClient();
  const { ensureSignersPresent } = usePrivySigners();
  
  return useMutation<SendResponse, SendError, SendRequest>({
    mutationFn: createSendFn(ensureSignersPresent),
    onSuccess: (_data, variables) => {
      // Refresh wallet balances for the chain involved, plus any aggregated "all chains" wallet query
      if (variables?.chainId) {
        queryClient.invalidateQueries({ queryKey: ["wallet_balance", variables.chainId] });
      }
      queryClient.invalidateQueries({ queryKey: ["wallet_balance", "all"], exact: false });
    },
  });
};


