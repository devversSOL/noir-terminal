# NOIR integration research

This document records candidate integrations. A listed provider is not automatically trusted: verify its live API response, chain ID, contract deployment and transaction semantics before enabling signing.

## Network

- Chain: Kinetiq Elysium mainnet
- Chain ID: `99901` (`0x1863d`)
- Native gas asset: HYPE, 18 decimals
- RPC candidate: `https://rpc.elysium.kinetiq.xyz`
- Explorer: `https://elysium.kinetiq.xyz/explorer`

Do not use `rpc.elysiumchain.tech` for this network. It belongs to the unrelated Vulcan Forged Elysium network (chain ID 1339). Chain ID must always be checked from `eth_chainId`.

## Candidate integrations

### Swap routing — HyperFlow

- Elysium API base: `https://ag-api.hyperflow.fun/v1/elysium`
- The API provides quote and swap transaction data.
- The swap response supplies a router and calldata. Treat the response as untrusted input: verify chain ID, token addresses, recipient, calldata target, amount, minimum output, deadline, and simulation result before asking the wallet to sign.
- Do not hardcode a router based only on a generic or HyperEVM page. Use the Elysium API response and independently verify the router deployment on Elysium.
- API reference: https://docs.hyperflow.fun/developers/agent-swap-guide
- API changelog: https://docs.hyperflow.fun/developers/changelog

### Market data and on-chain analytics — Bitquery

- GraphQL endpoint: `https://streaming.bitquery.io/graphql`
- WebSocket endpoint: `wss://streaming.bitquery.io/graphql`
- Elysium network selector: `EVM(network: elysium)`
- Trading network identifier: `bid:elysium`
- External API access requires a Bitquery token. Keep it server-side; never put it in browser code.
- Docs: https://docs.bitquery.io/docs/blockchain/elysium/

### Launchpad token discovery — PerpMe

- Public API: `https://perpme.fun/elysium/api/v1`
- Token list: `https://perpme.fun/elysium/tokenlist.json`
- Public integration guide describes token listing and buy/sell integration. Treat this as one discovery source, not a complete market universe.
- Docs: https://perpme.fun/elysium/docs/integration

### Privacy research — ERC-5564 / ephemeral

- ERC-5564 stealth addresses are a privacy primitive for private receiving addresses; they do not make all trading activity or transaction amounts private.
- An Elysium deployment reference lists the canonical ERC-5564 announcer and ERC-6538 registry. Confirm deployments, block heights, scanner behavior, token support, and operational risks before integrating.
- Research: https://ephemeral.money/docs/using/elysium/
- Standard: https://eips.ethereum.org/EIPS/eip-5564

## Integration gates

Before enabling a transaction flow:

1. Confirm `eth_chainId` equals `0x1863d` from the selected RPC and wallet.
2. Validate checksummed addresses and token decimals from chain data.
3. Validate quote response schema and expiry.
4. Validate the router is deployed on Elysium and matches the API response.
5. Simulate the exact transaction and enforce a minimum output.
6. Show the recipient, spend amount, approval amount, fees, slippage and deadline.
7. Require explicit wallet confirmation; never custody keys.
8. Test rejection, RPC failure, stale quote, chain switch, token approval and reverted transaction cases.

No trading or privacy feature should be described as production-ready until these gates pass.
