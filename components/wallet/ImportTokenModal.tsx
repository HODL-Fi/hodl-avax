"use client";

import React from "react";
import Modal from "@/components/ui/Modal";
import { useTokenAllowlist } from "@/stores/useTokenAllowlist";
import { mapHexChainIdToDextools, DextoolsChainId } from "@/utils/prices/dextools";
import { CHAIN_IDS } from "@/utils/constants/chainIds";

interface ImportTokenModalProps {
  open: boolean;
  onClose: () => void;
  chainIdHex?: string; // Optional: pre-select chain
}

export default function ImportTokenModal({ open, onClose, chainIdHex }: ImportTokenModalProps) {
  const { addToken, isAllowed } = useTokenAllowlist();
  const [tokenAddress, setTokenAddress] = React.useState("");
  const [selectedChainKey, setSelectedChainKey] = React.useState<string>("AVAX");
  const [error, setError] = React.useState<string>("");
  const [success, setSuccess] = React.useState(false);

  const CHAINS = React.useMemo(() => {
    const allChains = [
      { key: "BASE", name: "Base", hexId: CHAIN_IDS.BASE },
      { key: "AVAX", name: "Avalanche", hexId: CHAIN_IDS.AVAX },
    ];
    // Only include chains that exist in CHAIN_IDS
    return allChains.filter((c) => c.hexId);
  }, []);

  // Pre-select chain if provided
  React.useEffect(() => {
    if (chainIdHex && open) {
      const chain = CHAINS.find((c) => c.hexId === chainIdHex);
      if (chain) {
        setSelectedChainKey(chain.key);
      }
    }
  }, [chainIdHex, open, CHAINS]);

  const selectedChain = CHAINS.find((c) => c.key === selectedChainKey);
  const dextoolsChain = selectedChain ? mapHexChainIdToDextools(selectedChain.hexId) : null;

  const handleImport = () => {
    setError("");
    setSuccess(false);

    // Validate address
    const addr = tokenAddress.trim();
    if (!addr) {
      setError("Please enter a token address");
      return;
    }

    // Basic Ethereum address validation
    if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) {
      setError("Invalid token address format");
      return;
    }

    if (!dextoolsChain) {
      setError("Selected chain is not supported");
      return;
    }

    // Check if already allowed
    if (isAllowed(dextoolsChain, addr)) {
      setError("This token is already imported");
      return;
    }

    // Add to allowlist
    addToken(dextoolsChain, addr);
    setSuccess(true);
    setTokenAddress("");

    // Close after 1 second
    setTimeout(() => {
      setSuccess(false);
      onClose();
    }, 1000);
  };

  const handleClose = () => {
    setTokenAddress("");
    setError("");
    setSuccess(false);
    onClose();
  };

  return (
    <Modal open={open} onClose={handleClose}>
      <div className="space-y-4">
        <div className="flex items-start justify-between">
          <div className="text-[18px] font-semibold">Import token</div>
          <button
            type="button"
            aria-label="Close"
            onClick={handleClose}
            className="rounded-full p-2 text-gray-600 hover:bg-gray-100 cursor-pointer"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-[14px] font-medium text-gray-700 mb-1.5">Network</label>
            <div className="flex gap-2">
              {CHAINS.map((chain) => (
                <button
                  key={chain.key}
                  type="button"
                  onClick={() => setSelectedChainKey(chain.key)}
                  className={`flex-1 rounded-[14px] px-3 py-2 text-[14px] font-medium ${
                    selectedChainKey === chain.key
                      ? "bg-[#2200FF] text-white"
                      : "bg-gray-100 text-gray-800"
                  }`}
                >
                  {chain.name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[14px] font-medium text-gray-700 mb-1.5">Token contract address</label>
            <input
              type="text"
              value={tokenAddress}
              onChange={(e) => {
                setTokenAddress(e.target.value);
                setError("");
              }}
              placeholder="0x..."
              className="w-full rounded-[14px] border border-gray-200 bg-white px-4 py-3 text-[14px] outline-none focus:ring-2 focus:ring-[#2200FF]/40"
            />
            {error && <p className="mt-1.5 text-[12px] text-red-600">{error}</p>}
            {success && <p className="mt-1.5 text-[12px] text-green-600">Token imported successfully!</p>}
          </div>

          <div className="rounded-xl bg-yellow-50 border border-yellow-200 p-3">
            <p className="text-[12px] text-yellow-800">
              <strong>Warning:</strong> Importing tokens manually bypasses our safety checks. Only import tokens you trust.
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 rounded-[14px] bg-gray-200 px-4 py-3 text-[14px] font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleImport}
            className="flex-1 rounded-[14px] bg-[#2200FF] px-4 py-3 text-[14px] font-medium text-white cursor-pointer"
          >
            Import
          </button>
        </div>
      </div>
    </Modal>
  );
}
