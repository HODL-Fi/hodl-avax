import { useQuery } from "@tanstack/react-query";
import { getFetch } from "@/utils/api/fetch";

export interface EarnVaultSharesResponse {
  status: string;
  message: string;
  data: {
    shares: string;
    valueUSD: string;
    assets: string;
    poolShare: string;
  };
}

const getEarnVaultSharesFn = async (chainId: string): Promise<EarnVaultSharesResponse> => {
  const res = await getFetch<EarnVaultSharesResponse>(`/earn/vault/shares/${chainId}`);
  return res.data;
};

export const useGetEarnVaultShares = (chainId: string) => {
  return useQuery<EarnVaultSharesResponse, Error>({
    queryKey: ["earn_vault_shares", chainId],
    queryFn: () => getEarnVaultSharesFn(chainId),
    enabled: !!chainId,
    staleTime: 30 * 1000, // 30 seconds
    refetchOnWindowFocus: true,
  });
};
