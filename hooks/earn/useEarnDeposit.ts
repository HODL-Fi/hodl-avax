import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postFetch } from "@/utils/api/fetch";
import { refreshAccessTokenForOnchain } from "@/utils/auth/privyToken";
import { usePrivySigners } from "@/hooks/auth/usePrivySigners";

export interface EarnDepositRequest {
  amount: string;
  chainId: string;
}

export interface EarnDepositResponse {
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

export interface EarnDepositError {
  error?: string;
  message: string;
  statusCode?: number;
}

const earnDepositFn = (ensureSignersPresent: () => Promise<boolean>) => {
  return async (payload: EarnDepositRequest): Promise<EarnDepositResponse> => {
    const signersPresent = await ensureSignersPresent();
    if (!signersPresent) {
      console.warn("[EarnDeposit] Signers may not be present. Operation may fail with authorization signature error.");
    }

    const token = await refreshAccessTokenForOnchain();

    const res = await postFetch<EarnDepositResponse, EarnDepositRequest>(
      "/earn/deposit",
      payload
    );
    return res.data;
  };
};

export const useEarnDeposit = () => {
  const queryClient = useQueryClient();
  const { ensureSignersPresent } = usePrivySigners();

  return useMutation<EarnDepositResponse, EarnDepositError, EarnDepositRequest>({
    mutationFn: earnDepositFn(ensureSignersPresent),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["earn_vault_shares"], exact: false });
      queryClient.invalidateQueries({ queryKey: ["earn_metrics"], exact: false });
      queryClient.invalidateQueries({ queryKey: ["tx_history"] });
    },
  });
};
