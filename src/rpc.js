import { ELYSIUM_CHAIN, isElysiumChainId } from "./chain.js";

const RPC_URL = ELYSIUM_CHAIN.rpcUrls[0];

async function rpcBatch(calls, signal) {
  const body = calls.map(([method, params = []], id) => ({ jsonrpc: "2.0", id, method, params }));
  const response = await fetch(RPC_URL, { method: "POST", signal, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`RPC request failed (${response.status}).`);
  const results = await response.json();
  if (!Array.isArray(results)) throw new Error("RPC returned an invalid batch response.");
  return calls.map((_, id) => {
    const entry = results.find((r) => r.id === id);
    if (!entry || entry.error) throw new Error(entry?.error?.message || "RPC call failed.");
    return entry.result;
  });
}

export async function readNetworkStatus(signal) {
  const started = performance.now();
  const [chainId, blockHex, gasHex] = await rpcBatch([["eth_chainId"], ["eth_blockNumber"], ["eth_gasPrice"]], signal);
  return {
    chainOk: isElysiumChainId(chainId),
    block: Number.parseInt(blockHex, 16),
    gasGwei: Number(BigInt(gasHex)) / 1e9,
    latencyMs: Math.round(performance.now() - started)
  };
}

const BALANCE_OF_SELECTOR = "0x70a08231";

export async function readTokenBalance(token, owner, signal) {
  if (!/^0x[0-9a-f]{40}$/i.test(token) || !/^0x[0-9a-f]{40}$/i.test(owner)) throw new Error("Invalid address.");
  const data = BALANCE_OF_SELECTOR + owner.slice(2).toLowerCase().padStart(64, "0");
  const [result] = await rpcBatch([["eth_call", [{ to: token, data }, "latest"]]], signal);
  if (typeof result !== "string" || !/^0x[0-9a-f]*$/i.test(result)) throw new Error("Invalid balance response.");
  return result === "0x" ? 0n : BigInt(result);
}
