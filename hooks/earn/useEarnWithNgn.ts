import { useMutation } from "@tanstack/react-query";
import { postFetch } from "@/utils/api/fetch";

export interface EarnWithNgnRequest {
  amount: string;
  network: string;
}

export interface DepositAccount {
  bankCode: string;
  accountNumber: string;
  bankName: string;
  accountName: string;
}

export interface EarnWithNgnResponse {
  status: string;
  message: string;
  data: {
    transactionId: string;
    depositAccount: DepositAccount;
  };
}

export interface EarnWithNgnError {
  error?: string;
  message: string;
  statusCode?: number;
}

const earnWithNgnFn = async (
  payload: EarnWithNgnRequest
): Promise<EarnWithNgnResponse> => {
  const res = await postFetch<EarnWithNgnResponse, EarnWithNgnRequest>(
    "/earn/earn-with-ngn",
    payload
  );
  return res.data;
};

export const useEarnWithNgn = () => {
  return useMutation<EarnWithNgnResponse, EarnWithNgnError, EarnWithNgnRequest>({
    mutationFn: earnWithNgnFn,
  });
};
