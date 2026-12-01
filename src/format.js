const SUBSCRIPT_DIGITS = "₀₁₂₃₄₅₆₇₈₉";

export function toSubscript(value) {
  return String(value).split("").map((digit) => SUBSCRIPT_DIGITS[Number(digit)] ?? digit).join("");
}

function toNumber(value) {
  if (value === null || value === undefined || value === "") return NaN;
  return typeof value === "number" ? value : Number(value);
}

// Micro-cap prices use compressed zero notation: 0.0000000367 -> 0.0₇367
export function formatPrice(value) {
  const n = toNumber(value);
  if (!Number.isFinite(n)) return "—";
  if (n === 0) return "0";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  if (abs >= 1000) return sign + abs.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (abs >= 1) return sign + abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  if (abs >= 0.001) return sign + String(Number(abs.toPrecision(4)));

  let exponent = Math.floor(Math.log10(abs));
  let digits = Math.round(abs / 10 ** (exponent - 3));
  if (digits >= 10000) { digits = 1000; exponent += 1; }
  const zeros = -exponent - 1;
  const significant = String(digits).replace(/0+$/, "") || "0";
  return sign + "0.0" + toSubscript(zeros) + significant;
}

export function formatCompact(value, { prefix = "" } = {}) {
  const n = toNumber(value);
  if (!Number.isFinite(n)) return "—";
  if (Math.abs(n) < 1) return prefix + formatPrice(n);
  return prefix + new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: n >= 1000 ? 1 : 2 }).format(n);
}

export function formatUsd(value) {
  const n = toNumber(value);
  if (!Number.isFinite(n)) return "—";
  if (Math.abs(n) < 1) return "$" + formatPrice(n);
  return formatCompact(n, { prefix: "$" });
}

export function formatPercent(value, digits = 2) {
  const n = toNumber(value);
  if (!Number.isFinite(n)) return "—";
  return n.toFixed(digits) + "%";
}

export function formatAge(unixSeconds, nowMs = Date.now()) {
  const t = toNumber(unixSeconds);
  if (!Number.isFinite(t)) return "—";
  const seconds = Math.max(0, Math.floor(nowMs / 1000 - t));
  if (seconds < 60) return seconds + "s";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes + "m";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + "h";
  const days = Math.floor(hours / 24);
  return days + "d";
}

export function shortAddress(address, head = 6, tail = 4) {
  if (typeof address !== "string" || address.length < head + tail) return "—";
  return address.slice(0, head) + "…" + address.slice(-tail);
}

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}
