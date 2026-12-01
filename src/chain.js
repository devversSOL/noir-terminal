export const ELYSIUM_CHAIN_ID = 99901;
export const ELYSIUM_CHAIN_ID_HEX = "0x1863d";

const primaryRpc = "https://rpc.elysiumchain.tech";

export const ELYSIUM_CHAIN = Object.freeze({
  id: ELYSIUM_CHAIN_ID,
  chainIdHex: ELYSIUM_CHAIN_ID_HEX,
  name: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  // Only the primary candidate is offered to wallets until each endpoint is
  // independently checked with eth_chainId. Do not blindly trust RPC hostnames.
  rpcUrls: [primaryRpc],
  rpcCandidates: [
    primaryRpc,
    "https://rpc.elysiumchain.us",
    "https://elysium.drpc.org",
    "https://1339.rpc.thirdweb.com"
  ],
  blockExplorers: { default: { name: "Elysium Explorer", url: "https://explorer.elysiumchain.tech" } }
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
