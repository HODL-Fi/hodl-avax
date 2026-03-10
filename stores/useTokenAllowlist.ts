import { create } from "zustand";
import { persist } from "zustand/middleware";

interface TokenAllowlist {
  tokens: Set<string>; // Set of "chain:address" keys
  addToken: (chain: string, address: string) => void;
  removeToken: (chain: string, address: string) => void;
  isAllowed: (chain: string, address: string) => boolean;
  clear: () => void;
}

const makeKey = (chain: string, address: string): string => {
  return `${chain}:${address.toLowerCase()}`;
};

export const useTokenAllowlist = create<TokenAllowlist>()(
  persist(
    (set, get) => ({
      tokens: new Set<string>(),
      
      addToken: (chain: string, address: string) => {
        const key = makeKey(chain, address);
        set((state) => ({
          tokens: new Set([...state.tokens, key]),
        }));
      },
      
      removeToken: (chain: string, address: string) => {
        const key = makeKey(chain, address);
        set((state) => {
          const newSet = new Set(state.tokens);
          newSet.delete(key);
          return { tokens: newSet };
        });
      },
      
      isAllowed: (chain: string, address: string) => {
        const key = makeKey(chain, address);
        return get().tokens.has(key);
      },
      
      clear: () => {
        set({ tokens: new Set() });
      },
    }),
    {
      name: "token-allowlist",
      // Convert Set to array for storage, and back to Set on load
      storage: {
        getItem: (name) => {
          const str = localStorage.getItem(name);
          if (!str) return null;
          const parsed = JSON.parse(str);
          return {
            state: {
              ...parsed.state,
              tokens: new Set(parsed.state.tokens || []),
            },
          };
        },
        setItem: (name, value) => {
          localStorage.setItem(
            name,
            JSON.stringify({
              ...value,
              state: {
                ...value.state,
                tokens: Array.from(value.state.tokens),
              },
            })
          );
        },
        removeItem: (name) => localStorage.removeItem(name),
      },
    }
  )
);
