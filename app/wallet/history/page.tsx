"use client";

import React from "react";
import BorrowTopNav from "@/components/BorrowTopNav";
import { TransactionsList } from "@/components/transactions";
import { TransactionItemProps } from "@/components/transactions/TransactionItem";
import useGetUserTxHistory from "@/hooks/user/useGetUserTxHistory";
import useGetUserDeposits, { UserDeposit } from "@/hooks/user/useGetUserDeposits";
import { parseTransaction } from "@/utils/transactions/parseTransaction";
import { formatTransactionAmountWithSign, formatTransactionTimestamp } from "@/utils/transactions/formatTransaction";
import { useTokenPrices } from "@/hooks/prices/useTokenPrices";
import { useTokenMetadataBatch } from "@/hooks/prices/useTokenMetadata";
import { mapHexChainIdToDextools, makeDextoolsPriceKey, isTokenNotFound } from "@/utils/prices/dextools";
import { useNgnConversion } from "@/hooks/useNgnConversion";
import { getTokenDecimals, ETHER_ADDRESS, getKnownTokenSymbol } from "@/utils/constants/tokenDecimals";
import { getWethAddressForChain } from "@/utils/constants/wethAddresses";
import { LOCAL_TOKEN_ICONS } from "@/utils/constants/localTokenIcons";
import { CNGN_ADDRESSES } from "@/utils/constants/cngn";
import { CHAIN_IDS } from "@/utils/constants/chainIds";
import { walletTypeToChainIdHex } from "@/utils/transactions/walletTypeToChainIdHex";

const LOCAL_ICONS = [...LOCAL_TOKEN_ICONS];

export default function WalletHistoryPage() {
  const { data: allTransactions, isLoading: txLoading } = useGetUserTxHistory();
  const { data: depositsByChain, isLoading: depositsLoading } = useGetUserDeposits();
  const { convertUsdToNgn } = useNgnConversion();

  // Filter transactions to only send and swap
  const sendAndSwapTransactions = React.useMemo(() => {
    if (!allTransactions) return [];
    return allTransactions.filter(
      (tx) => tx.transactionType === "SWAP" || 
      (tx.transactionType === "WITHDRAW" && tx.remark.toLowerCase().includes("send"))
    );
  }, [allTransactions]);

  // Collect token addresses from send/swap transactions for metadata
  const txTokenAddresses = React.useMemo(() => {
    if (!sendAndSwapTransactions) return [];
    const addresses = new Set<string>();
    sendAndSwapTransactions.forEach((tx) => {
      if (tx.transactionType === "SWAP" && tx.collateralAssets && tx.collateralAssets.length > 0) {
        addresses.add(tx.collateralAssets[0].toLowerCase());
      } else {
        const addressPattern = /0x[a-fA-F0-9]{40}/;
        const match = tx.remark.match(addressPattern);
        if (match) {
          addresses.add(match[0].toLowerCase());
        }
      }
    });
    return Array.from(addresses);
  }, [sendAndSwapTransactions]);

  // Build price token requests for send/swap transactions
  const txPriceTokens = React.useMemo(() => {
    if (!sendAndSwapTransactions) return [];
    const tokens: { chain: ReturnType<typeof mapHexChainIdToDextools>; address: string }[] = [];
    const seen = new Set<string>();

    sendAndSwapTransactions.forEach((tx) => {
      let address: string | null = null;
      if (tx.transactionType === "SWAP" && tx.collateralAssets && tx.collateralAssets.length > 0) {
        address = tx.collateralAssets[0].toLowerCase();
      } else {
        const addressPattern = /0x[a-fA-F0-9]{40}/;
        const match = tx.remark.match(addressPattern);
        if (!match) return;
        address = match[0].toLowerCase();
      }

      if (!address) return;

      // Determine chain from walletType
      const chainIdHex = walletTypeToChainIdHex(tx.walletType) || Object.values(CHAIN_IDS)[0] || "0x2105";
      if (!chainIdHex) return;
      const dextoolsChain = mapHexChainIdToDextools(chainIdHex);
      if (!dextoolsChain) return;

      // For Ether address, use WETH address for pricing
      let priceAddress = address;
      if (address === "0x0000000000000000000000000000000000000001") {
        const wethAddr = getWethAddressForChain(chainIdHex);
        if (!wethAddr) return;
        priceAddress = wethAddr.toLowerCase();
      }

      const key = makeDextoolsPriceKey(dextoolsChain, priceAddress);
      if (seen.has(key)) return;
      seen.add(key);
      tokens.push({ chain: dextoolsChain, address: priceAddress });
    });

    return tokens;
  }, [sendAndSwapTransactions]);

  // Build price token requests for deposits
  const depositPriceTokens = React.useMemo(() => {
    if (!depositsByChain) return [];
    const tokens: { chain: ReturnType<typeof mapHexChainIdToDextools>; address: string }[] = [];
    const seen = new Set<string>();

    Object.entries(depositsByChain).forEach(([chainIdHex, deposits]) => {
      const dextoolsChain = mapHexChainIdToDextools(chainIdHex);
      if (!dextoolsChain) return;

      deposits.forEach((deposit) => {
        // For native tokens (ETH), use WETH address for pricing
        let priceAddress: string | null = null;
        if (!deposit.rawContract.address || deposit.rawContract.address === "null") {
          // Native token (ETH)
          const wethAddr = getWethAddressForChain(chainIdHex);
          if (wethAddr) {
            priceAddress = wethAddr.toLowerCase();
          } else {
            return; // Skip if no WETH address
          }
        } else {
          priceAddress = deposit.rawContract.address.toLowerCase();
        }

        if (!priceAddress) return;

        const key = makeDextoolsPriceKey(dextoolsChain, priceAddress);
        if (seen.has(key)) return;
        seen.add(key);
        tokens.push({ chain: dextoolsChain, address: priceAddress });
      });
    });

    return tokens;
  }, [depositsByChain]);

  // Combine all price tokens
  const allPriceTokens = React.useMemo(() => {
    const combined = [...txPriceTokens, ...depositPriceTokens];
    const seen = new Set<string>();
    return combined.filter((token) => {
      // Filter out tokens with undefined chain
      if (!token.chain) return false;
      const key = makeDextoolsPriceKey(token.chain, token.address);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [txPriceTokens, depositPriceTokens]);

  const { data: tokenPrices } = useTokenPrices(allPriceTokens as any);
  const { data: tokenMetadata } = useTokenMetadataBatch(allPriceTokens as any);

  // Parse send/swap transactions
  const parsedTxTransactions = React.useMemo(() => {
    if (!sendAndSwapTransactions) return [];
    return sendAndSwapTransactions.map((tx) => {
      // Extract token address
      let tokenAddress: string | null = null;
      if (tx.transactionType === "SWAP" && tx.collateralAssets && tx.collateralAssets.length > 0) {
        tokenAddress = tx.collateralAssets[0].toLowerCase();
      } else {
        const addressPattern = /0x[a-fA-F0-9]{40}/;
        const match = tx.remark.match(addressPattern);
        tokenAddress = match ? match[0].toLowerCase() : null;
      }

      // Get token metadata
      let metadata: { symbol?: string | null; decimals?: number | null; name?: string | null } = {};
      if (tokenAddress) {
        const chainIdHex = walletTypeToChainIdHex(tx.walletType) || Object.values(CHAIN_IDS)[0] || "0x2105";
        const dextoolsChain = chainIdHex ? mapHexChainIdToDextools(chainIdHex) : undefined;
        if (dextoolsChain && tokenMetadata) {
          let metaAddress = tokenAddress;
          if (tokenAddress === "0x0000000000000000000000000000000000000001" && chainIdHex) {
            const wethAddr = getWethAddressForChain(chainIdHex);
            if (wethAddr) metaAddress = wethAddr.toLowerCase();
          }
          const priceKey = makeDextoolsPriceKey(dextoolsChain, metaAddress);
          const meta = tokenMetadata[priceKey];
          if (meta) {
            metadata = {
              symbol: meta.symbol ?? null,
              decimals: meta.decimals ?? null,
              name: meta.name ?? null,
            };
          }
        }
      }

      return parseTransaction(tx, metadata);
    });
  }, [sendAndSwapTransactions, tokenMetadata]);

  // Parse deposits into transaction format
  const parsedDepositTransactions = React.useMemo(() => {
    if (!depositsByChain) return [];

    const deposits: Array<{
      id: string;
      type: "deposit";
      status: "success";
      amount: string;
      normalizedAmount: number;
      tokenAddress: string | null;
      tokenSymbol: string | null;
      tokenDecimals: number;
      transactionHash: string;
      walletType: string;
      createdAt: string;
      updatedAt: string;
      remark: string;
    }> = [];

    Object.entries(depositsByChain).forEach(([chainIdHex, chainDeposits]) => {
      chainDeposits.forEach((deposit) => {
        // Determine token address
        let tokenAddress: string | null = null;
        let tokenSymbol: string | null = deposit.asset || null;
        let decimals = 18; // Default
        const isNativeToken = !deposit.rawContract.address || deposit.rawContract.address === "null";

        if (isNativeToken) {
          // Native token (ETH) - preserve original asset symbol
          tokenAddress = ETHER_ADDRESS;
          tokenSymbol = deposit.asset || "ETH";
          decimals = parseInt(deposit.rawContract.decimal || "0x12", 16);
        } else {
          // TypeScript: rawContract.address could be null, but we already checked isNativeToken
          if (!deposit.rawContract.address) return; // Skip if address is null
          tokenAddress = deposit.rawContract.address.toLowerCase();
          decimals = parseInt(deposit.rawContract.decimal || "0x12", 16);
        }

        // Get token metadata if available (for decimals and other info, but preserve native token symbol)
        const dextoolsChain = mapHexChainIdToDextools(chainIdHex);
        if (dextoolsChain && tokenMetadata && tokenAddress) {
          let metaAddress = tokenAddress;
          if (tokenAddress === ETHER_ADDRESS && chainIdHex) {
            const wethAddr = getWethAddressForChain(chainIdHex);
            if (wethAddr) metaAddress = wethAddr.toLowerCase();
          }
          const priceKey = makeDextoolsPriceKey(dextoolsChain, metaAddress);
          const meta = tokenMetadata[priceKey];
          if (meta) {
            // For native tokens, preserve the original asset symbol (ETH), don't use WETH
            if (!isNativeToken) {
              tokenSymbol = meta.symbol ?? tokenSymbol;
            }
            decimals = meta.decimals ?? decimals;
          }
        }

        // Fallback to known token symbols
        if (!tokenSymbol && tokenAddress) {
          tokenSymbol = getKnownTokenSymbol(tokenAddress);
        }

        // Get decimals from known tokens if not available
        if (tokenAddress) {
          const knownDecimals = getTokenDecimals(decimals, tokenSymbol, tokenAddress);
          decimals = knownDecimals;
        }

        const normalizedAmount = deposit.value;

        deposits.push({
          id: deposit.uniqueId,
          type: "deposit" as const,
          status: "success" as const,
          amount: deposit.rawContract.value,
          normalizedAmount,
          tokenAddress,
          tokenSymbol,
          tokenDecimals: decimals,
          transactionHash: deposit.hash,
          walletType: `base-mainnet`, // Default, could be improved
          createdAt: deposit.metadata.blockTimestamp,
          updatedAt: deposit.metadata.blockTimestamp,
          remark: `Received ${normalizedAmount} ${tokenSymbol || "TOKEN"}`,
        });
      });
    });

    return deposits;
  }, [depositsByChain, tokenMetadata]);

  // Convert all transactions to TransactionItemProps format
  const transactionItems = React.useMemo<TransactionItemProps[]>(() => {
    const allParsed = [...parsedTxTransactions, ...parsedDepositTransactions];

    return allParsed.map((tx) => {
      // Get token price and logo
      let tokenPriceUsd = 0;
      let tokenLogo: string | undefined = undefined;

      if (tx.tokenAddress) {
        // Check local token icons first
        if (tx.tokenSymbol) {
          const symbolLower = tx.tokenSymbol.toLowerCase();
          if (symbolLower === "mnt") {
            tokenLogo = "/chains/mantle.svg";
          } else if (LOCAL_ICONS.includes(symbolLower)) {
            tokenLogo = `/assets/${symbolLower}.svg`;
          }
        }

        // Check Ether by address
        if (!tokenLogo && tx.tokenAddress.toLowerCase() === ETHER_ADDRESS.toLowerCase()) {
          if (LOCAL_ICONS.includes("eth")) {
            tokenLogo = "/assets/eth.svg";
          }
        }

        // Check cNGN by address
        if (!tokenLogo) {
          const normalizedAddr = tx.tokenAddress.toLowerCase();
          if (CNGN_ADDRESSES.includes(normalizedAddr)) {
            tokenLogo = "/assets/cngn.svg";
          }
        }

        // Try DEXTools metadata
        if (!tokenLogo && tokenMetadata) {
          const chainIdHex = tx.walletType?.toLowerCase().includes("base") ? "0x2105" : 
                           Object.values(CHAIN_IDS)[0] || "0x2105";
          const dextoolsChain = mapHexChainIdToDextools(chainIdHex);
          if (dextoolsChain) {
            let metaAddress = tx.tokenAddress;
            if (tx.tokenAddress.toLowerCase() === ETHER_ADDRESS.toLowerCase() && chainIdHex) {
              const wethAddr = getWethAddressForChain(chainIdHex);
              if (wethAddr) metaAddress = wethAddr.toLowerCase();
            }
            const priceKey = makeDextoolsPriceKey(dextoolsChain, metaAddress);
            const meta = tokenMetadata[priceKey];
            if (meta?.logo) {
              tokenLogo = meta.logo;
            }
          }
        }

        // Get token price
        if (tokenPrices) {
          const chainIdHex = tx.walletType?.toLowerCase().includes("base") ? "0x2105" : 
                           Object.values(CHAIN_IDS)[0] || "0x2105";
          const dextoolsChain = mapHexChainIdToDextools(chainIdHex);
          if (dextoolsChain) {
            let priceAddress = tx.tokenAddress;
            if (tx.tokenAddress.toLowerCase() === ETHER_ADDRESS.toLowerCase()) {
              const wethAddr = chainIdHex ? getWethAddressForChain(chainIdHex) : null;
              if (wethAddr) {
                priceAddress = wethAddr.toLowerCase();
              }
            }
            const priceKey = makeDextoolsPriceKey(dextoolsChain, priceAddress);
            const priceResult = tokenPrices?.[priceKey];
            tokenPriceUsd = (priceResult && !isTokenNotFound(priceResult)) ? priceResult.price ?? 0 : 0;
          }
        }
      }

      const amount = formatTransactionAmountWithSign(tx, tokenPriceUsd, convertUsdToNgn);
      const timestamp = formatTransactionTimestamp(tx.createdAt);

      // Determine transaction type for display
      let displayType: TransactionItemProps["type"] = tx.type;
      if (tx.type === "withdraw" && tx.remark.toLowerCase().includes("send")) {
        displayType = "send";
      }

      // Set title for special transaction types
      let title: string | undefined = undefined;
      if (tx.type === "offramp") {
        title = "Off-ramp";
      } else if (tx.type === "deposit" && tx.remark?.toLowerCase().includes("vault")) {
        title = "Deposit Collateral";
      } else if (tx.type === "withdraw" && tx.remark?.toLowerCase().includes("vault")) {
        title = "Withdraw Collateral";
      }

      return {
        id: tx.id,
        type: displayType,
        title,
        amount,
        timestamp,
        status: tx.status,
        tokenLogo,
        href: `/home/transactions/${tx.id}?type=${displayType}&status=${tx.status}`,
      };
    }).sort((a, b) => {
      // Sort by timestamp (newest first)
      const dateA = allParsed.find((tx) => tx.id === a.id)?.createdAt || "";
      const dateB = allParsed.find((tx) => tx.id === b.id)?.createdAt || "";
      return new Date(dateB).getTime() - new Date(dateA).getTime();
    });
  }, [parsedTxTransactions, parsedDepositTransactions, tokenPrices, tokenMetadata, convertUsdToNgn]);

  const isLoading = txLoading || depositsLoading;

  return (
    <div className="min-h-dvh">
      <main className="px-3 text-left">
        <div className="sticky top-0 z-20 bg-white/80 backdrop-blur supports-[backdrop-filter]:bg-white/60">
          <BorrowTopNav title="History" subtitle="Your recent wallet activity" showBack />
        </div>
        <section className="mt-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-300 border-t-gray-600" />
            </div>
          ) : transactionItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-4 rounded-[16px] border border-gray-200 bg-white">
              <div className="text-[16px] font-semibold text-gray-900">No Transactions</div>
              <div className="text-[12px] text-gray-600 mt-1 text-center">
                You don't have any wallet transactions yet.
              </div>
            </div>
          ) : (
            <TransactionsList items={transactionItems} linkBase="/home/transactions" />
          )}
        </section>
      </main>
    </div>
  );
}
