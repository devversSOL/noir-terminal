import { ELYSIUM_CHAIN_ID } from "./chain.js";

// Public, keyless PerpMe launchpad API for Elysium. One discovery source, not the full market.
export const MARKET_API_BASE = "https://perpme.fun/elysium/api/v1";
const ALLOWED_IMAGE_ORIGIN = "https://perpme.fun";

export const DISCOVERY_SORTS = Object.freeze({ active: "last_trade", new: "new", graduated: "graduated" });
export const CANDLE_INTERVALS = Object.freeze(["1m", "5m", "15m", "1h", "4h", "1d"]);

export function isAddress(value) {
  return typeof value === "string" && /^0x[0-9a-f]{40}$/i.test(value);
}

export function safeImageUrl(value) {
  try {
    const url = new URL(value);
    return url.origin === ALLOWED_IMAGE_ORIGIN ? url.href : null;
  } catch {
    return null;
  }
}

async function getJson(path, signal) {
  const response = await fetch(MARKET_API_BASE + path, { signal, headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`Market data request failed (${response.status}).`);
  return response.json();
}

function onElysium(token) {
  return token && token.chain_id === ELYSIUM_CHAIN_ID && isAddress(token.address);
}

export async function listTokens(view = "active", signal) {
  const sort = DISCOVERY_SORTS[view] ?? DISCOVERY_SORTS.active;
  const data = await getJson(`/tokens?sort=${sort}&stage=all&limit=100`, signal);
  const items = Array.isArray(data?.items) ? data.items.filter(onElysium) : [];
  return { items, total: Number.isFinite(data?.total) ? data.total : items.length };
}

export async function getToken(address, signal) {
  if (!isAddress(address)) throw new Error("Invalid token address.");
  const token = await getJson(`/tokens/${address.toLowerCase()}`, signal);
  if (!onElysium(token)) throw new Error("Token is not on Elysium (chain ID 99901).");
  return token;
}

export async function getTrades(address, signal, limit = 60) {
  const data = await getJson(`/tokens/${address.toLowerCase()}/trades?limit=${limit}`, signal);
  return Array.isArray(data?.items) ? data.items : [];
}

export async function getHolders(address, signal, limit = 25) {
  const data = await getJson(`/tokens/${address.toLowerCase()}/holders?limit=${limit}`, signal);
  return { items: Array.isArray(data?.items) ? data.items : [], total: Number.isFinite(data?.total) ? data.total : null };
}

export async function getCandles(address, interval = "15m", signal, limit = 300) {
  const safeInterval = CANDLE_INTERVALS.includes(interval) ? interval : "15m";
  const data = await getJson(`/tokens/${address.toLowerCase()}/candles?interval=${safeInterval}&limit=${limit}`, signal);
  const items = Array.isArray(data?.items) ? data.items : [];
  return items
    .map((c) => ({ time: Number(c.time), open: Number(c.open), high: Number(c.high), low: Number(c.low), close: Number(c.close), volume: Number(c.volume_quote), trades: Number(c.trades) }))
    .filter((c) => [c.time, c.open, c.high, c.low, c.close].every(Number.isFinite))
    .sort((a, b) => a.time - b.time);
}
