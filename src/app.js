import { detectWallets, connectWallet, watchWallet, getNativeBalance, formatHypeBalance } from "./wallet.js";
import { ELYSIUM_CHAIN, ELYSIUM_CHAIN_ID } from "./chain.js";
import { listTokens, getToken, getTrades, getHolders, getCandles, isAddress, safeImageUrl } from "./market.js";
import { readNetworkStatus, readTokenBalance } from "./rpc.js";
import { CandleChart } from "./chart.js";
import { formatPrice, formatUsd, formatCompact, formatAge, formatPercent, shortAddress, escapeHtml as esc } from "./format.js";

const EXPLORER = ELYSIUM_CHAIN.blockExplorers.default.url;
const TOTAL_SUPPLY = 1_000_000_000;
const LIST_REFRESH_MS = 30_000;
const TOKEN_REFRESH_MS = 20_000;
const NETWORK_REFRESH_MS = 8_000;

const $ = (selector) => document.querySelector(selector);
const els = {
  search: $("#search"), list: $("#token-list"), listCount: $("#list-count"),
  head: $("#token-head"), stats: $("#token-stats"), readout: $("#chart-readout"), chartEmpty: $("#chart-empty"),
  activity: $("#activity-body"), amount: $("#amount"), amountUnit: $("#amount-unit"), presets: $("#presets"),
  preview: $("#preview"), gates: $("#gates"), connect: $("#connect"), netPill: $("#net-pill"), netBlock: $("#net-block"),
  walletAddress: $("#wallet-address"), walletProvider: $("#wallet-provider"), walletNative: $("#wallet-native"),
  walletToken: $("#wallet-token"), walletTokenLabel: $("#wallet-token-label"), toast: $("#toast"),
  statusDot: $("#status-dot"), statusBlock: $("#status-block"), statusGas: $("#status-gas"),
  statusLatency: $("#status-latency"), statusUpdated: $("#status-updated")
};

const state = {
  view: "active", tokens: [], total: 0, listError: null, listUpdatedAt: null, filter: "",
  selected: null, detail: null, trades: [], holders: { items: [], total: null }, candles: [], tokenLoading: false,
  interval: "15m", activityTab: "trades",
  side: "buy", amount: "", slippage: 1,
  wallet: null, walletChainOk: false, nativeBalance: null, tokenBalance: null,
  network: null, networkError: false
};

const chart = new CandleChart($("#chart"), { onHover: renderReadout });
let tokenAbort = null;

const VENUES = { "uniswap-v4": "Uniswap V4", "uniswap-v3": "Uniswap V3", "ramses-v3": "Ramses V3" };
const venueLabel = (venue) => VENUES[venue] ?? (venue ? String(venue) : "—");
const isHash = (value) => typeof value === "string" && /^0x[0-9a-f]{64}$/i.test(value);
const currentToken = () => state.detail ?? state.tokens.find((t) => t.address === state.selected) ?? null;
const quoteUnit = (token) => (token?.quote_token?.native ? "HYPE" : token?.quote_token?.symbol || "HYPE");

function notify(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => els.toast.classList.remove("show"), 3800);
}

function logoHtml(token, size) {
  const src = safeImageUrl(token?.image);
  const initial = esc((token?.symbol || "?").slice(0, 1).toUpperCase());
  return `<span class="logo logo-${size}" data-initial="${initial}" aria-hidden="true">${src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">` : ""}</span>`;
}

function addressLink(address, label) {
  if (!isAddress(address)) return "—";
  return `<a class="mono link" href="${EXPLORER}/address/${address}" target="_blank" rel="noopener noreferrer">${esc(label ?? shortAddress(address))}</a>`;
}

/* ---------- Discovery ---------- */

function filteredTokens() {
  const q = state.filter.trim().toLowerCase();
  if (!q) return state.tokens;
  return state.tokens.filter((t) => t.symbol?.toLowerCase().includes(q) || t.name?.toLowerCase().includes(q) || t.address.toLowerCase().startsWith(q));
}

function renderList() {
  els.list.setAttribute("aria-busy", String(!state.tokens.length && !state.listError));
  if (!state.tokens.length) {
    els.listCount.textContent = "—";
    els.list.innerHTML = state.listError
      ? `<li class="list-empty"><strong>Market data unavailable</strong><span>${esc(state.listError)}</span></li>`
      : Array.from({ length: 10 }, () => `<li class="row-skeleton" aria-hidden="true"><span></span><span></span></li>`).join("");
    return;
  }
  const rows = filteredTokens();
  els.listCount.textContent = state.filter ? `${rows.length} / ${state.tokens.length}` : `${state.tokens.length} of ${state.total}`;
  if (!rows.length) {
    const hint = isAddress(state.filter.trim()) ? "Press Enter to load this contract." : "Try a symbol, name, or contract address.";
    els.list.innerHTML = `<li class="list-empty"><strong>No matching tokens</strong><span>${hint}</span></li>`;
    return;
  }
  const timeLabel = state.view === "active" ? "Last" : "Age";
  els.list.innerHTML = rows.map((t) => {
    const pct = Math.min(100, Math.max(0, Number(t.progress_pct) || 0));
    const time = state.view === "active" ? t.last_trade_at : t.created_at;
    return `<li><button type="button" class="token-row" data-address="${esc(t.address)}" aria-current="${t.address === state.selected}">
      ${logoHtml(t, "sm")}
      <span class="row-main">
        <span class="row-top"><b>${esc(t.symbol)}</b><span class="row-name">${esc(t.name)}</span></span>
        <span class="row-meta mono"><span>${timeLabel} ${formatAge(time)}</span><span>${formatCompact(t.trade_count)} tx</span><span>${esc(venueLabel(t.venue))}</span></span>
      </span>
      <span class="row-side mono">
        <span class="row-mcap">${formatUsd(t.market_cap_usd)}</span>
        <span class="progress${t.graduated ? " done" : ""}" title="Graduation progress ${pct.toFixed(0)}%"><i style="width:${pct}%"></i></span>
      </span>
    </button></li>`;
  }).join("");
}

async function refreshList() {
  try {
    const { items, total } = await listTokens(state.view);
    state.tokens = items;
    state.total = total;
    state.listError = null;
    state.listUpdatedAt = Date.now();
    if (!state.selected && items.length) selectToken(items[0].address, { replace: true });
  } catch (error) {
    state.listError = error?.message || "Could not reach the market data source.";
  }
  renderList();
  renderStatus();
}

/* ---------- Selected token ---------- */

function renderHead() {
  const t = currentToken();
  if (!t) {
    els.head.innerHTML = `<div class="head-skeleton" aria-hidden="true"><span></span><span></span></div>`;
    return;
  }
  els.head.innerHTML = `
    ${logoHtml(t, "lg")}
    <div class="head-id">
      <div class="head-title"><h1>${esc(t.symbol)}</h1><span class="head-name">${esc(t.name)}</span>${t.graduated ? `<span class="badge gold">Graduated</span>` : ""}</div>
      <div class="head-sub mono">
        <button type="button" class="copy" data-copy="${esc(t.address)}" aria-label="Copy contract address ${esc(t.address)}">${shortAddress(t.address, 8, 6)}
          <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5" y="5" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M3 10.5V4a1 1 0 0 1 1-1h6.5" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>
        </button>
        <span>${esc(venueLabel(t.venue))}</span>
        <span>Quote ${esc(t.quote_token?.symbol ?? "—")}</span>
        <a class="link" href="${EXPLORER}/token/${esc(t.address)}" target="_blank" rel="noopener noreferrer">Explorer<span class="sr-only"> (opens in new tab)</span> ↗</a>
      </div>
    </div>
    <div class="head-price">
      <span class="mono price">${formatPrice(t.price_quote)} <small>${esc(t.quote_token?.symbol ?? "")}</small></span>
      <span class="mono muted">${formatUsd(t.price_usd)}</span>
    </div>`;
}

function renderStats() {
  const t = currentToken();
  const burned = Number(state.detail?.burned);
  const stats = [
    ["Market cap", formatUsd(t?.market_cap_usd)],
    ["Liquidity", state.detail?.reserves?.quote ? `${formatCompact(state.detail.reserves.quote)} ${esc(t.quote_token?.symbol ?? "")}` : "—"],
    ["Holders", state.holders.total != null ? formatCompact(state.holders.total) : "—"],
    ["Trades", t ? formatCompact(t.trade_count) : "—"],
    ["Burned", Number.isFinite(burned) ? formatPercent((burned / TOTAL_SUPPLY) * 100) : "—"],
    ["Pool fee", state.detail?.trading?.fee_pct != null ? formatPercent(state.detail.trading.fee_pct, 1) : "—"],
    ["Last trade", t ? `${formatAge(t.last_trade_at)} ago` : "—"],
    ["Created", t ? `${formatAge(t.created_at)} ago` : "—"]
  ];
  els.stats.innerHTML = stats.map(([label, value]) => `<div><dt>${label}</dt><dd class="mono">${value}</dd></div>`).join("");
}

function renderReadout(candle) {
  const t = currentToken();
  const c = candle ?? state.candles.at(-1);
  if (!c) { els.readout.textContent = ""; return; }
  const change = c.open ? ((c.close - c.open) / c.open) * 100 : 0;
  const cls = change >= 0 ? "up" : "down";
  const time = new Date(c.time * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
  els.readout.innerHTML = `<span class="muted">${esc(time)}</span>
    <span><i>O</i>${formatPrice(c.open)}</span><span><i>H</i>${formatPrice(c.high)}</span><span><i>L</i>${formatPrice(c.low)}</span><span><i>C</i>${formatPrice(c.close)}</span>
    <span class="${cls}">${change >= 0 ? "+" : ""}${change.toFixed(2)}%</span>
    <span><i>Vol</i>${formatCompact(c.volume)} ${esc(t?.quote_token?.symbol ?? "")}</span>`;
}

function renderChart() {
  chart.setData(state.candles, state.interval);
  const empty = !state.candles.length;
  els.chartEmpty.hidden = !empty;
  if (empty) els.chartEmpty.textContent = state.tokenLoading ? "Loading candles…" : "No trades in this range yet.";
  renderReadout(null);
}

function renderTrades() {
  const t = currentToken();
  if (!state.trades.length) return `<p class="table-empty">${state.tokenLoading ? "Loading trades…" : "No trades recorded yet."}</p>`;
  const rows = state.trades.map((trade) => {
    const side = trade.side === "buy" ? "buy" : trade.side === "sell" ? "sell" : null;
    const tx = isHash(trade.tx_hash) ? `<a class="link" href="${EXPLORER}/tx/${trade.tx_hash}" target="_blank" rel="noopener noreferrer" aria-label="View transaction on explorer">↗</a>` : "";
    return `<tr>
      <td class="muted">${formatAge(trade.timestamp)}</td>
      <td>${side ? `<span class="side ${side}">${side === "buy" ? "Buy" : "Sell"}</span>` : "—"}</td>
      <td class="num">${formatPrice(trade.price_quote)}</td>
      <td class="num">${formatCompact(trade.amount_token)}</td>
      <td class="num ${side ?? ""}">${formatCompact(trade.amount_quote)}</td>
      <td>${addressLink(trade.trader)}</td>
      <td class="num">${tx}</td>
    </tr>`;
  }).join("");
  return `<table class="data mono"><thead><tr><th scope="col">Age</th><th scope="col">Side</th><th scope="col" class="num">Price</th>
    <th scope="col" class="num">${esc(t?.symbol ?? "Token")}</th><th scope="col" class="num">${esc(t?.quote_token?.symbol ?? "Quote")}</th>
    <th scope="col">Trader</th><th scope="col" class="num"><span class="sr-only">Transaction</span></th></tr></thead><tbody>${rows}</tbody></table>`;
}

function renderHolders() {
  if (!state.holders.items.length) return `<p class="table-empty">${state.tokenLoading ? "Loading holders…" : "No holder data available."}</p>`;
  const max = Math.max(...state.holders.items.map((h) => Number(h.share_pct) || 0), 1);
  const rows = state.holders.items.map((h, i) => {
    const share = Number(h.share_pct) || 0;
    const label = h.label === "pool" ? "Pool" : h.label === "burn" ? "Burn" : h.label ? String(h.label) : "";
    return `<tr>
      <td class="muted">${i + 1}</td>
      <td>${addressLink(h.address)}${label ? ` <span class="badge">${esc(label)}</span>` : ""}</td>
      <td class="num">${formatCompact(h.balance)}</td>
      <td class="share"><span class="share-bar"><i style="width:${(share / max) * 100}%"></i></span><span class="num">${formatPercent(share)}</span></td>
    </tr>`;
  }).join("");
  return `<table class="data mono"><thead><tr><th scope="col">#</th><th scope="col">Holder</th><th scope="col" class="num">Balance</th><th scope="col" class="num">Share</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function renderContract() {
  const d = state.detail;
  if (!d) return `<p class="table-empty">${state.tokenLoading ? "Loading contract data…" : "Contract data unavailable."}</p>`;
  const trading = d.trading ?? {};
  const security = d.security ?? {};
  const yesNo = (v, good) => (v == null ? "—" : `<span class="${v === good ? "ok" : "warn"}">${v ? "Yes" : "No"}</span>`);
  const group = (title, rows) => `<section class="kv-group"><h3>${title}</h3><dl>${rows.filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl></section>`;
  return `<div class="kv-grid">
    ${group("Execution route", [
      ["Venue", esc(venueLabel(trading.kind ?? d.venue))],
      ["Router", addressLink(trading.router, shortAddress(trading.router, 8, 6))],
      trading.router_interface ? ["Interface", esc(trading.router_interface)] : null,
      ["Quoter", addressLink(trading.quoter, shortAddress(trading.quoter, 8, 6))],
      trading.pool ? ["Pool", addressLink(trading.pool, shortAddress(trading.pool, 8, 6))] : null,
      trading.fee_pct != null ? ["Pool fee", formatPercent(trading.fee_pct, 1)] : null,
      trading.note ? ["Note", esc(trading.note)] : null
    ])}
    ${group("Token safety (reported by source)", [
      ["Fixed supply", yesNo(security.fixed_supply, true)],
      ["Mintable", yesNo(security.mintable, false)],
      security.liquidity ? ["Liquidity", esc(security.liquidity)] : null,
      ["Launch limits", d.limits ? (d.limits.active ? `<span class="warn">Active · max ${formatCompact(d.limits.max_wallet)}</span>` : `<span class="ok">Ended</span>`) : "—"],
      ["Transfer tax", d.tax ? `<span class="warn">Present</span>` : `<span class="ok">None reported</span>`],
      d.fees ? ["Creator fees", `${formatPercent(d.fees.creator_share_pct, 0)} to ${esc(d.fees.creator_share_goes_to ?? "—")}`] : null,
      ["Creator", addressLink(d.creator, shortAddress(d.creator, 8, 6))]
    ])}
  </div>
  <p class="kv-foot">Safety fields come from the PerpMe API and are not independently verified by NOIR. Confirm on the explorer before trading.</p>`;
}

function renderActivity() {
  const tab = state.activityTab;
  document.querySelectorAll("[data-activity]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.activity === tab)));
  els.activity.innerHTML = tab === "holders" ? renderHolders() : tab === "contract" ? renderContract() : renderTrades();
}

async function loadToken({ silent = false } = {}) {
  const address = state.selected;
  if (!address) return;
  tokenAbort?.abort();
  const controller = new AbortController();
  tokenAbort = controller;
  if (!silent) { state.tokenLoading = true; renderAll(); }
  const [detail, trades, holders, candles] = await Promise.allSettled([
    getToken(address, controller.signal), getTrades(address, controller.signal),
    getHolders(address, controller.signal), getCandles(address, state.interval, controller.signal)
  ]);
  if (controller.signal.aborted || state.selected !== address) return;
  state.tokenLoading = false;
  if (detail.status === "fulfilled") state.detail = detail.value;
  else if (!silent) notify(detail.reason?.message || "Could not load token.");
  if (trades.status === "fulfilled") state.trades = trades.value;
  if (holders.status === "fulfilled") state.holders = holders.value;
  if (candles.status === "fulfilled") state.candles = candles.value;
  renderAll();
  refreshTokenBalance();
}

async function loadCandles() {
  const address = state.selected;
  if (!address) return;
  try {
    const candles = await getCandles(address, state.interval);
    if (state.selected === address) { state.candles = candles; renderChart(); }
  } catch {
    notify("Could not load candles for this interval.");
  }
}

function selectToken(address, { replace = false } = {}) {
  if (!isAddress(address)) return;
  const normalized = address.toLowerCase();
  if (normalized === state.selected) return;
  state.selected = normalized;
  state.detail = null; state.trades = []; state.holders = { items: [], total: null }; state.candles = []; state.tokenBalance = null;
  const hash = `#/token/${normalized}`;
  if (location.hash !== hash) history[replace ? "replaceState" : "pushState"](null, "", hash);
  renderList();
  loadToken();
}

/* ---------- Ticket ---------- */

function renderTicket() {
  const t = currentToken();
  const buying = state.side === "buy";
  const unit = buying ? quoteUnit(t) : t?.symbol ?? "Token";
  document.querySelectorAll("[data-side]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.side === state.side)));
  document.querySelectorAll("[data-slippage]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.slippage) === state.slippage)));
  els.amountUnit.textContent = unit;
  document.querySelector(".ticket").dataset.side = state.side;

  if (buying) {
    els.presets.innerHTML = ["0.1", "0.5", "1", "5"].map((v) => `<button type="button" data-preset="${v}">${v}</button>`).join("");
  } else {
    const has = state.tokenBalance != null && state.tokenBalance > 0n;
    els.presets.innerHTML = [25, 50, 100].map((p) => `<button type="button" data-percent="${p}"${has ? "" : " disabled"}>${p === 100 ? "Max" : p + "%"}</button>`).join("");
  }

  const amount = Number(state.amount);
  const price = Number(t?.price_quote);
  const feePct = state.detail?.trading?.fee_pct;
  const fee = Number.isFinite(feePct) ? feePct / 100 : null;
  const valid = amount > 0 && price > 0;
  const gross = valid ? (buying ? amount / price : amount * price) : null;
  const est = gross != null ? gross * (1 - (fee ?? 0)) : null;
  const min = est != null ? est * (1 - state.slippage / 100) : null;
  const outUnit = buying ? t?.symbol ?? "" : quoteUnit(t);
  const router = state.detail?.trading?.router;

  els.preview.innerHTML = [
    ["Indicative receive", est != null ? `${formatCompact(est)} ${esc(outUnit)}` : "—"],
    [`Minimum at ${state.slippage}%`, min != null ? `${formatCompact(min)} ${esc(outUnit)}` : "—"],
    ["Pool fee", fee != null ? formatPercent(feePct, 1) : "—"],
    ["Price impact", `<span class="muted">Needs on-chain quote</span>`],
    ["Route", router ? `${esc(venueLabel(state.detail.trading.kind))} · ${shortAddress(router)}` : "—"]
  ].map(([k, v]) => `<div><dt>${k}</dt><dd class="mono">${v}</dd></div>`).join("")
    + `<p class="preview-note">Estimated from the last traded price. Not a quote.</p>`;

  const gates = [
    [state.wallet && state.walletChainOk, "Wallet connected on Elysium 99901"],
    [false, "Live quote from the venue quoter"],
    [false, "Exact transaction simulation"],
    [false, "Router independently verified"]
  ];
  els.gates.innerHTML = gates.map(([ok, label]) => `<li data-ok="${Boolean(ok)}"><span class="gate-icon" aria-hidden="true"></span>${label}<span class="sr-only">: ${ok ? "met" : "pending"}</span></li>`).join("");
}

/* ---------- Wallet ---------- */

let unwatchWallet = () => {};

function resetWallet() {
  state.wallet = null; state.walletChainOk = false; state.nativeBalance = null; state.tokenBalance = null;
  unwatchWallet(); unwatchWallet = () => {};
  renderWallet(); renderTicket();
}

function renderWallet() {
  const t = currentToken();
  els.walletTokenLabel.textContent = t?.symbol ?? "Token";
  if (!state.wallet) {
    els.connect.textContent = "Connect wallet";
    els.connect.removeAttribute("data-connected");
    els.walletProvider.textContent = "Not connected";
    els.walletAddress.textContent = "—"; els.walletNative.textContent = "—"; els.walletToken.textContent = "—";
    return;
  }
  els.connect.textContent = shortAddress(state.wallet.address);
  els.connect.dataset.connected = "true";
  els.walletProvider.textContent = `${state.wallet.walletName} · ${state.walletChainOk ? "Elysium" : "Wrong network"}`;
  els.walletAddress.textContent = shortAddress(state.wallet.address, 8, 6);
  els.walletNative.textContent = state.nativeBalance != null ? formatHypeBalance(state.nativeBalance, 4) : "Loading…";
  els.walletToken.textContent = state.tokenBalance != null ? formatCompact(formatHypeBalance(state.tokenBalance, 6)) : "—";
}

async function refreshTokenBalance() {
  if (!state.wallet || !state.selected) return;
  const address = state.selected;
  try {
    const balance = await readTokenBalance(address, state.wallet.address);
    if (state.selected === address) { state.tokenBalance = balance; renderWallet(); renderTicket(); }
  } catch { /* balance stays unknown */ }
}

async function refreshNativeBalance() {
  if (!state.wallet) return;
  try { state.nativeBalance = await getNativeBalance(state.wallet.provider, state.wallet.address); }
  catch { state.nativeBalance = null; }
  renderWallet();
}

els.connect.addEventListener("click", async () => {
  if (state.wallet) { navigator.clipboard?.writeText(state.wallet.address).then(() => notify("Wallet address copied.")); return; }
  const wallets = detectWallets();
  if (!wallets.length) { notify("No EVM wallet detected. Install Phantom or another EVM wallet."); return; }
  const selected = wallets.find((w) => w.isPhantom) || wallets[0];
  els.connect.disabled = true;
  els.connect.textContent = "Connecting…";
  try {
    const connection = await connectWallet(selected.provider);
    unwatchWallet();
    state.wallet = connection;
    state.walletChainOk = connection.chainId === ELYSIUM_CHAIN_ID;
    unwatchWallet = watchWallet(connection.provider, {
      onAccountsChanged(accounts) {
        if (!accounts?.length) { resetWallet(); return; }
        state.wallet = { ...state.wallet, address: accounts[0] };
        refreshNativeBalance(); refreshTokenBalance();
      },
      onChainChanged(chainId) {
        state.walletChainOk = chainId === ELYSIUM_CHAIN_ID;
        if (!state.walletChainOk) notify("Switch back to Elysium before using NOIR.");
        renderWallet(); renderTicket();
      },
      onDisconnect: resetWallet
    });
    renderWallet(); renderTicket();
    refreshNativeBalance(); refreshTokenBalance();
    notify("Wallet connected to Elysium. Execution remains locked until all gates pass.");
  } catch (error) {
    notify(error?.message || "Wallet connection failed.");
    renderWallet();
  } finally {
    els.connect.disabled = false;
  }
});

/* ---------- Network ---------- */

async function refreshNetwork() {
  try {
    state.network = await readNetworkStatus();
    state.networkError = false;
  } catch {
    state.networkError = true;
  }
  renderStatus();
}

function renderStatus() {
  const n = state.network;
  const netState = state.networkError ? "error" : n ? (n.chainOk ? "ok" : "warn") : "pending";
  els.netPill.dataset.state = netState;
  els.statusDot.dataset.state = netState;
  els.netBlock.textContent = n ? "#" + n.block.toLocaleString("en-US") : "—";
  els.statusBlock.textContent = n ? n.block.toLocaleString("en-US") : "—";
  els.statusGas.textContent = n ? `${n.gasGwei < 1 ? n.gasGwei.toFixed(3) : n.gasGwei.toFixed(2)} gwei` : "—";
  els.statusLatency.textContent = state.networkError ? "unreachable" : n ? `${n.latencyMs} ms` : "—";
  els.statusUpdated.textContent = state.listUpdatedAt ? `${formatAge(state.listUpdatedAt / 1000)} ago` : state.listError ? "unavailable" : "—";
}

/* ---------- Events ---------- */

function renderAll() {
  renderHead(); renderStats(); renderChart(); renderActivity(); renderTicket(); renderWallet();
}

document.querySelectorAll("[data-view]").forEach((button) => button.addEventListener("click", () => {
  if (state.view === button.dataset.view) return;
  state.view = button.dataset.view;
  document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-selected", String(b === button)));
  state.tokens = []; renderList(); refreshList();
}));

els.list.addEventListener("click", (event) => {
  const row = event.target.closest(".token-row");
  if (row) selectToken(row.dataset.address);
});

document.querySelectorAll("[data-activity]").forEach((b) => b.addEventListener("click", () => { state.activityTab = b.dataset.activity; renderActivity(); }));

document.querySelectorAll("[data-interval]").forEach((b) => b.addEventListener("click", () => {
  state.interval = b.dataset.interval;
  document.querySelectorAll("[data-interval]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  loadCandles();
}));

document.querySelectorAll("[data-side]").forEach((b) => b.addEventListener("click", () => { state.side = b.dataset.side; state.amount = ""; els.amount.value = ""; renderTicket(); }));
document.querySelectorAll("[data-slippage]").forEach((b) => b.addEventListener("click", () => { state.slippage = Number(b.dataset.slippage); renderTicket(); }));

els.amount.addEventListener("input", () => {
  const cleaned = els.amount.value.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1");
  if (cleaned !== els.amount.value) els.amount.value = cleaned;
  state.amount = cleaned;
  renderTicket();
});

els.presets.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button || button.disabled) return;
  if (button.dataset.preset) state.amount = button.dataset.preset;
  else if (button.dataset.percent && state.tokenBalance != null) {
    const portion = (state.tokenBalance * BigInt(button.dataset.percent)) / 100n;
    state.amount = formatHypeBalance(portion, 4);
  }
  els.amount.value = state.amount;
  renderTicket();
});

els.head.addEventListener("click", (event) => {
  const button = event.target.closest("[data-copy]");
  if (!button) return;
  navigator.clipboard?.writeText(button.dataset.copy).then(() => notify("Contract address copied."), () => notify("Clipboard unavailable."));
});

els.search.addEventListener("input", () => { state.filter = els.search.value; renderList(); });
els.search.addEventListener("keydown", (event) => {
  if (event.key === "Escape") { els.search.value = ""; state.filter = ""; renderList(); els.search.blur(); return; }
  if (event.key !== "Enter" || event.nativeEvent?.isComposing || event.isComposing || event.keyCode === 229) return;
  const value = els.search.value.trim();
  const match = filteredTokens()[0];
  if (isAddress(value)) selectToken(value);
  else if (match) selectToken(match.address);
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "/" || event.target.closest("input, textarea, [contenteditable]")) return;
  event.preventDefault();
  els.search.focus();
});

document.addEventListener("error", (event) => {
  if (event.target instanceof HTMLImageElement && event.target.parentElement?.classList.contains("logo")) event.target.remove();
}, true);

function tokenFromHash() {
  const match = location.hash.match(/^#\/token\/(0x[0-9a-fA-F]{40})$/);
  return match ? match[1].toLowerCase() : null;
}
window.addEventListener("popstate", () => { const a = tokenFromHash(); if (a) selectToken(a, { replace: true }); });

function every(ms, fn) {
  setInterval(() => { if (!document.hidden) fn(); }, ms);
}

/* ---------- Boot ---------- */

renderAll();
renderList();
const initial = tokenFromHash();
if (initial) selectToken(initial, { replace: true });
refreshList();
refreshNetwork();
every(LIST_REFRESH_MS, refreshList);
every(TOKEN_REFRESH_MS, () => loadToken({ silent: true }));
every(NETWORK_REFRESH_MS, refreshNetwork);
every(5_000, renderStatus);
every(30_000, () => { if (state.wallet) refreshNativeBalance(); });
