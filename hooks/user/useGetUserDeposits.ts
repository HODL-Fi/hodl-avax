import { useQuery } from "@tanstack/react-query";
import { postFetch } from "@/utils/api/fetch";
import { CHAIN_IDS } from "@/utils/constants/chainIds";

export interface UserDeposit {
  blockNum: string;
  uniqueId: string;
  hash: string;
  from: string;
  to: string;
  value: number;
  erc721TokenId: string | null;
  erc1155Metadata: string | null;
  tokenId: string | null;
  asset: string;
  category: string;
  rawContract: {
    value: string;
    address: string | null;
    decimal: string;
  };
  metadata: {
    blockTimestamp: string;
  };
}

export type UserDepositsByChain = Record<string, UserDeposit[]>;

const useGetUserDeposits = () => {
  // Get all chain IDs as hex strings
  const chainIds = Object.values(CHAIN_IDS);
  
  return useQuery<UserDepositsByChain, Error>({
    queryKey: ["user_deposits", ...chainIds.sort()],
    queryFn: async () => {
      const response = await postFetch<UserDepositsByChain, { chainIds: string[] }>(
        "/users/user-deposits",
        { chainIds }
      );
      return response.data;
    },
    enabled: chainIds.length > 0,
    staleTime: 30000, // 30 seconds
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
};

export default useGetUserDeposits;
