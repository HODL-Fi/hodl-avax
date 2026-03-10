import { useMutation } from "@tanstack/react-query";
import { postFetch } from "@/utils/api/fetch";

export interface InitiateOnrampRequest {
  amount: string;
  network: string;
}

export interface DepositAccount {
  accountNumber: string;
  accountName: string;
  bankCode: string;
  bankName: string;
}

export interface InitiateOnrampResponse {
  status: string;
  message: string;
  data: {
    type: string;
    status: string;
    transactionId: string;
    depositAccount: DepositAccount;
  };
}

export interface InitiateOnrampError {
  error?: string;
  message: string;
  statusCode?: number;
}

const initiateOnrampFn = async (
  payload: InitiateOnrampRequest
): Promise<InitiateOnrampResponse> => {
  const res = await postFetch<InitiateOnrampResponse, InitiateOnrampRequest>(
    "/on-ramp/initiate",
    payload
  );
  return res.data;
};

export const useInitiateOnramp = () => {
  return useMutation<InitiateOnrampResponse, InitiateOnrampError, InitiateOnrampRequest>({
    mutationFn: initiateOnrampFn,
  });
};
