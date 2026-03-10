import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postFetch } from "@/utils/api/fetch";
import { refreshAccessTokenForOnchain } from "@/utils/auth/privyToken";
import { usePrivySigners } from "@/hooks/auth/usePrivySigners";

export interface EarnWithdrawRequest {
  amount: string;
  chainId: string;
}

export interface EarnWithdrawResponse {
  status: string;
  message: string;
  data: {
    transactionHash: string;
    amount: string;
    chainId: string;
    type: string;
    timestamp: string;
  };
}

export interface EarnWithdrawError {
  error?: string;
  message: string;
  statusCode?: number;
}

const earnWithdrawFn = (ensureSignersPresent: () => Promise<boolean>) => {
  return async (payload: EarnWithdrawRequest): Promise<EarnWithdrawResponse> => {
    const signersPresent = await ensureSignersPresent();
    if (!signersPresent) {
      console.warn("[EarnWithdraw] Signers may not be present. Operation may fail with authorization signature error.");
    }

    const token = await refreshAccessTokenForOnchain();

    const res = await postFetch<EarnWithdrawResponse, EarnWithdrawRequest>(
      "/earn/withdraw",
      payload
    );
    return res.data;
  };
};

export const useEarnWithdraw = () => {
  const queryClient = useQueryClient();
  const { ensureSignersPresent } = usePrivySigners();

  return useMutation<EarnWithdrawResponse, EarnWithdrawError, EarnWithdrawRequest>({
    mutationFn: earnWithdrawFn(ensureSignersPresent),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["earn_vault_shares"], exact: false });
      queryClient.invalidateQueries({ queryKey: ["earn_metrics"], exact: false });
      queryClient.invalidateQueries({ queryKey: ["tx_history"] });
    },
  });
};
