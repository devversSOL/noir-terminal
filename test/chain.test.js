import test from "node:test";
import assert from "node:assert/strict";
import { ELYSIUM_CHAIN, ELYSIUM_CHAIN_ID, ELYSIUM_CHAIN_ID_HEX, normalizeChainId, isElysiumChainId, getAddElysiumChainParams } from "../src/chain.js";

test("Elysium identity uses chain ID 99901", () => {
  assert.equal(ELYSIUM_CHAIN_ID,99901);
  assert.equal(ELYSIUM_CHAIN_ID_HEX,"0x1863d");
  assert.equal(ELYSIUM_CHAIN.id,99901);
});
test("normalizes decimal and hexadecimal chain IDs", () => {
  assert.equal(normalizeChainId("0x1863d"),99901);
  assert.equal(normalizeChainId("99901"),99901);
  assert.equal(normalizeChainId(99901),99901);
  assert.ok(Number.isNaN(normalizeChainId("not-a-chain")));
});
test("rejects unrelated networks", () => {
  assert.equal(isElysiumChainId("0x1863d"),true);
  assert.equal(isElysiumChainId("0x1"),false);
});
test("wallet network parameters contain RPC and explorer candidates", () => {
  const params=getAddElysiumChainParams();
  assert.equal(params.chainId,"0x1863d");
  assert.ok(params.rpcUrls.length>0);
  assert.equal(params.blockExplorerUrls[0],"https://elysium.kinetiq.xyz/explorer");
});

import { formatHypeBalance } from "../src/wallet.js";

test("formats HYPE balance from wei without floating point conversion", () => {
  assert.equal(formatHypeBalance(1_500_000_000_000_000_000n), "1.50000");
  assert.equal(formatHypeBalance(0n), "0.00000");
});
