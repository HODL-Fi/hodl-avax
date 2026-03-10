import { useQuery } from "@tanstack/react-query";
import { getFetch } from "@/utils/api/fetch";

export interface EarnMetricsResponse {
  status: string;
  message: string;
  data: {
    totalSupply: string;
    totalAssets: string;
    totalBorrows?: string;
    sharePrice: string;
    tvlUSD: string;
  };
}

const getEarnMetricsFn = async (chainId: string): Promise<EarnMetricsResponse> => {
  const res = await getFetch<EarnMetricsResponse>(`/earn/metrics/${chainId}`);
  return res.data;
};

export const useGetEarnMetrics = (chainId: string) => {
  return useQuery<EarnMetricsResponse, Error>({
    queryKey: ["earn_metrics", chainId],
    queryFn: () => getEarnMetricsFn(chainId),
    enabled: !!chainId,
    staleTime: 30 * 1000, // 30 seconds
    refetchOnWindowFocus: true,
  });
};
