import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postFetch } from "@/utils/api/fetch";

export interface RepayLoanWithNgnRequest {
  amount: string;
  network: string;
  loanId: string | number;
  tokenAddress: string;
}

export interface DepositAccount {
  bankCode: string;
  accountNumber: string;
  bankName: string;
  accountName: string;
}

export interface RepayLoanWithNgnResponse {
  status: string;
  message: string;
  data: {
    transactionId: string;
    depositAccount: DepositAccount;
  };
}

export interface RepayLoanWithNgnError {
  error?: string;
  message: string;
  statusCode?: number;
}

const repayLoanWithNgnFn = async (
  payload: RepayLoanWithNgnRequest
): Promise<RepayLoanWithNgnResponse> => {
  const res = await postFetch<RepayLoanWithNgnResponse, RepayLoanWithNgnRequest>(
    "/lending/repay-with-ngn",
    payload
  );
  return res.data;
};

export const useRepayLoanWithNgn = () => {
  const queryClient = useQueryClient();

  return useMutation<RepayLoanWithNgnResponse, RepayLoanWithNgnError, RepayLoanWithNgnRequest>({
    mutationFn: repayLoanWithNgnFn,
    onSuccess: () => {
      // Invalidate relevant queries after successful order creation
      queryClient.invalidateQueries({ queryKey: ["active_loan_positions"], exact: false });
      queryClient.invalidateQueries({ queryKey: ["tx_history"] });
    },
  });
};
