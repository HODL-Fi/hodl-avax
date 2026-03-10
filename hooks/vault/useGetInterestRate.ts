import { useQuery } from "@tanstack/react-query";
import { getFetch2 } from "@/utils/api/fetch";

export interface InterestRateResponse {
  interestRate: number; // basis points (e.g. 500 => 5.00% APR)
  penaltyRate: number; // basis points PER DAY (e.g. 100 => 1.00% per day)
}

function chainIdToPathParam(chainId: number | string | null | undefined): string | null {
  if (chainId === null || chainId === undefined) return null;
  const s = String(chainId).trim();
  return s ? encodeURIComponent(s) : null;
}

export default function useGetInterestRate(chainId: number | string | null, enabled: boolean = true) {
  const chainParam = chainIdToPathParam(chainId);

  return useQuery<InterestRateResponse, Error>({
    queryKey: ["interest_rate", chainParam],
    queryFn: async () => {
      if (!chainParam) throw new Error("chainId is required");
      return await getFetch2<InterestRateResponse>(`/lending/interest-rate/${chainParam}`);
    },
    enabled: enabled && Boolean(chainParam),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

