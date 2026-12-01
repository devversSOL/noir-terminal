export const ELYSIUM_CHAIN_ID = 99901;
export const ELYSIUM_CHAIN_ID_HEX = "0x1863d";

const primaryRpc = "https://rpc.elysium.kinetiq.xyz";

export const ELYSIUM_CHAIN = Object.freeze({
  id: ELYSIUM_CHAIN_ID,
  chainIdHex: ELYSIUM_CHAIN_ID_HEX,
  name: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  // Kinetiq Elysium mainnet (99901), not the unrelated Vulcan Elysium (1338/1339).
  // Keep a single RPC here until additional endpoints are independently verified.
  rpcUrls: [primaryRpc],
  blockExplorers: {
    default: { name: "Elysium Explorer", url: "https://elysium.kinetiq.xyz/explorer" }
  }
});

export function normalizeChainId(value) {
  if (typeof value === "number" && Number.isSafeInteger(value)) return value;
  if (typeof value !== "string") return NaN;
  if (/^0x[0-9a-f]+$/i.test(value)) return Number.parseInt(value, 16);
  if (/^\d+$/.test(value)) return Number.parseInt(value, 10);
  return NaN;
}

export function isElysiumChainId(value) {
  return normalizeChainId(value) === ELYSIUM_CHAIN_ID;
}

export function getAddElysiumChainParams() {
  return {
    chainId: ELYSIUM_CHAIN_ID_HEX,
    chainName: ELYSIUM_CHAIN.name,
    nativeCurrency: { ...ELYSIUM_CHAIN.nativeCurrency },
    rpcUrls: [...ELYSIUM_CHAIN.rpcUrls],
    blockExplorerUrls: [ELYSIUM_CHAIN.blockExplorers.default.url]
  };
}
