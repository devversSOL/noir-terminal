import test from "node:test";
import assert from "node:assert/strict";
import { formatPrice, formatUsd, formatCompact, formatAge, shortAddress, escapeHtml } from "../src/format.js";
import { isAddress, safeImageUrl } from "../src/market.js";

test("compresses leading zeros in micro-cap prices", () => {
  assert.equal(formatPrice("0.000000036749983394"), "0.0₇3675");
  assert.equal(formatPrice(0.00000135315587763), "0.0₅1353");
  assert.equal(formatPrice(0.00000009999999), "0.0₆1");
});
test("formats regular prices and missing values", () => {
  assert.equal(formatPrice(0.0123456), "0.01235");
  assert.equal(formatPrice(12.5), "12.50");
  assert.equal(formatPrice(null), "—");
  assert.equal(formatPrice("not-a-number"), "—");
});
test("formats compact USD and token amounts", () => {
  assert.equal(formatUsd(93300.0977), "$93.3K");
  assert.equal(formatUsd(null), "—");
  assert.equal(formatCompact("3162528.039"), "3.2M");
});
test("formats ages relative to now", () => {
  const now = 1_000_000 * 1000;
  assert.equal(formatAge(1_000_000 - 30, now), "30s");
  assert.equal(formatAge(1_000_000 - 3600 * 5, now), "5h");
  assert.equal(formatAge(1_000_000 - 86400 * 2, now), "2d");
});
test("shortens addresses and escapes HTML", () => {
  assert.equal(shortAddress("0x11aed7f6b23bb9ccb2bbf9e39e67ddf7f4210999"), "0x11ae…0999");
  assert.equal(escapeHtml(`<img src=x onerror="a">`), "&lt;img src=x onerror=&quot;a&quot;&gt;");
});
test("only trusts PerpMe image origin and valid addresses", () => {
  assert.equal(safeImageUrl("https://perpme.fun/elysium/api/v1/tokens/0x1/logo"), "https://perpme.fun/elysium/api/v1/tokens/0x1/logo");
  assert.equal(safeImageUrl("javascript:alert(1)"), null);
  assert.equal(safeImageUrl("https://evil.example/logo.png"), null);
  assert.equal(isAddress("0x11aed7f6b23bb9ccb2bbf9e39e67ddf7f4210999"), true);
  assert.equal(isAddress("0x123"), false);
});
