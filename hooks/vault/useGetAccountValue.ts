import { useQuery } from "@tanstack/react-query";
import { postFetch } from "@/utils/api/fetch";


export interface AccountValue {
  collateralValue: number | string;
  debtValue: number | string;
  availableToBorrow: number | string;
}

export interface AccountValueByChain {
  [chainId: string]: AccountValue;
}

const useGetAccountValue = (chainIds: Array<number | string> = []) => {
  return useQuery<AccountValueByChain, Error>({
    queryKey: ["account_value", ...chainIds.sort()],
    queryFn: async () => {
      if (chainIds.length === 0) return {};
      try {
      const response = await postFetch<AccountValueByChain, { chainIds: string[] }>(
        "/lending/account-values",
        { chainIds: chainIds.map(String) }
      );
      return response.data;
      } catch (error) {
        // If account values endpoint fails, return empty object instead of throwing
        // This prevents blocking wallet balance queries
        console.warn("[useGetAccountValue] Account values endpoint failed, returning empty values:", error);
        return {};
      }
    },
    enabled: chainIds.length > 0,
    staleTime: Infinity,      
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false, // Don't retry on failure to avoid blocking other queries
  });
};

export default useGetAccountValue;
