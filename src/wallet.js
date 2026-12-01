import { ELYSIUM_CHAIN_ID, ELYSIUM_CHAIN_ID_HEX, getAddElysiumChainParams, isElysiumChainId, normalizeChainId } from "./chain.js";

function injectedProviders() {
  if (typeof window === "undefined") return [];
  const providers = [
    window.phantom?.ethereum,
    ...(Array.isArray(window.ethereum?.providers) ? window.ethereum.providers : []),
    window.ethereum
  ].filter((provider) => provider?.request);
  return [...new Set(providers)];
}

export function detectWallets() {
  return injectedProviders().map((provider) => ({
    provider,
    name: provider.isPhantom ? "Phantom" : provider.isMetaMask ? "MetaMask" : "EVM wallet",
    isPhantom: Boolean(provider.isPhantom),
    isMetaMask: Boolean(provider.isMetaMask)
  }));
}

async function switchToElysium(provider) {
  const chainId = await provider.request({ method: "eth_chainId" });
  if (isElysiumChainId(chainId)) return;

  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: ELYSIUM_CHAIN_ID_HEX }]
    });
  } catch (error) {
    if (error?.code !== 4902) throw error;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [getAddElysiumChainParams()]
    });
  }

  const confirmed = await provider.request({ method: "eth_chainId" });
  if (!isElysiumChainId(confirmed)) throw new Error("Wallet did not switch to Elysium (chain ID 99901).");
}

export async function connectWallet(provider) {
  if (!provider?.request) throw new Error("No compatible EVM wallet provider found.");
  const accounts = await provider.request({ method: "eth_requestAccounts" });
  if (!Array.isArray(accounts) || !accounts[0]) throw new Error("Wallet did not return an account.");
  await switchToElysium(provider);
  const chainId = normalizeChainId(await provider.request({ method: "eth_chainId" }));
  if (chainId !== ELYSIUM_CHAIN_ID) throw new Error("Connected wallet is not on Elysium.");
  return {
    address: accounts[0],
    chainId,
    provider,
    walletName: provider.isPhantom ? "Phantom" : provider.isMetaMask ? "MetaMask" : "EVM wallet"
  };
}

export function watchWallet(provider, handlers = {}) {
  if (!provider?.on) return () => {};
  const onAccountsChanged = (accounts) => handlers.onAccountsChanged?.(accounts);
  const onChainChanged = (chainId) => handlers.onChainChanged?.(normalizeChainId(chainId));
  const onDisconnect = (error) => handlers.onDisconnect?.(error);
  provider.on("accountsChanged", onAccountsChanged);
  provider.on("chainChanged", onChainChanged);
  provider.on("disconnect", onDisconnect);
  return () => {
    provider.removeListener?.("accountsChanged", onAccountsChanged);
    provider.removeListener?.("chainChanged", onChainChanged);
    provider.removeListener?.("disconnect", onDisconnect);
  };
}

export async function getNativeBalance(provider, address) {
  if (!provider?.request || !/^0x[a-f0-9]{40}$/i.test(address || "")) {
    throw new Error("A valid EVM address and wallet provider are required.");
  }
  const hexBalance = await provider.request({
    method: "eth_getBalance",
    params: [address, "latest"]
  });
  if (typeof hexBalance !== "string" || !/^0x[0-9a-f]+$/i.test(hexBalance)) {
    throw new Error("Wallet returned an invalid native balance.");
  }
  return BigInt(hexBalance);
}

export function formatHypeBalance(wei, fractionDigits = 5) {
  const value = typeof wei === "bigint" ? wei : BigInt(wei);
  const scale = 10n ** 18n;
  const whole = value / scale;
  const fraction = (value % scale).toString().padStart(18, "0").slice(0, fractionDigits);
  return fractionDigits > 0 ? whole.toString() + "." + fraction : whole.toString();
}
