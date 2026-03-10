import { useQuery } from "@tanstack/react-query";
import { getFetch2 } from "@/utils/api/fetch";

export interface TxHistory {
  id: string;
  transactionType: "BORROW" | "DEPOSIT" | "WITHDRAW" | "SWAP" | "SEND" | "REPAY";
  remark: string;
  transactionHash: string;
  amount: string;
  status: "SUCCESS" | "PENDING" | "FAILED" | "INITIATED" | "VALIDATED" | "COMPLETED" | "REFUNDED";
  walletType: string;
  createdAt: string;
  updatedAt: string;
  transactionNo?: string;
  collateralAssets?: string[];
  sourceChain?: string;
  targetChain?: string;
  receiver?: {
    name: string;
    accountNumber: string;
    bankName: string;
    currency?: string;
  };
}

const EXCLUDED_WALLET_TYPES = new Set(["bnb-mainnet"]);

const useGetUserTxHistory = () => {
  return useQuery<TxHistory[], Error>({
    queryKey: ["tx_history"],
    queryFn: async () => {
      const history = await getFetch2<TxHistory[]>("/users/history");
      return (history ?? []).filter((tx) => !EXCLUDED_WALLET_TYPES.has(String(tx.walletType)));
    },
    staleTime: 10000, // 10 seconds - shorter for swap/offramp status updates
    refetchInterval: (query) => {
      // Poll more frequently if there are pending/initiated/validated swap or offramp transactions
      const data = query.state.data;
      if (!data) return false;
      
      const hasActiveTransaction = data.some(
        (tx) => {
          const statusUpper = String(tx.status).toUpperCase();
          const isActiveStatus = 
            statusUpper === "PENDING" ||
            statusUpper === "INITIATED" ||
            statusUpper === "VALIDATED";
          
          // Check for swap transactions
          if (tx.transactionType === "SWAP" && isActiveStatus) {
            return true;
          }
          
          // Check for offramp borrow transactions (BORROW with receiver = offramp to NGN)
          if (
            tx.transactionType === "BORROW" &&
            tx.receiver &&
            isActiveStatus
          ) {
            return true;
          }
          
          return false;
        }
      );
      
      // Poll every 15 seconds if there are active swap/offramp transactions
      return hasActiveTransaction ? 15000 : false;
    },
    refetchOnWindowFocus: true, // Refetch when window regains focus
    refetchOnReconnect: true, // Refetch when connection is restored
    retry: false,
  });
};

export default useGetUserTxHistory;