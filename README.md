# NOIR

**Trade beyond the obvious.**

NOIR is an independent Elysium EVM trading-terminal project.

## Status

Initial foundation setup. Wallet connectivity and chain validation are being implemented; swaps, order routing, market feeds, and privacy routes are not enabled until their Elysium-compatible providers and contracts are verified.

- Elysium chain ID: `99901` (`0x1863d`)
- Mainnet RPC: `https://rpc.elysium.kinetiq.xyz`
- Explorer: `https://elysium.kinetiq.xyz/explorer`
- Wallets: injected EVM wallets, including Phantom's EVM provider
- Non-custodial: NOIR never requests or stores private keys

## Development

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
npm test
```

## Attribution and licensing

This is an independent implementation. The reviewed ArdeaFinance repository did not expose a license file or clear reuse license, so its source code has not been copied into NOIR. Choose a license for this repository before distributing it.

## Roadmap

1. Elysium network and wallet foundation
2. Market data and token discovery
3. Verified swap router and transaction simulation
4. Orders and portfolio views
5. Privacy infrastructure assessment
6. Security review and deployment
