# Project State

## Completed phases

- Phase 0 (scaffold): **green**. Foundry 1.10.1 is installed; Solidity 0.8.24 is selected; OpenZeppelin Contracts v5.7.0 is pinned; Next.js production build passes. Scaffold commit: `ad32b90` (`Phase 0 scaffold`).
- Phase 1 (TicketNFT): **green**. Event creation, paid minting, max supply and per-wallet limits, pull-payment proceeds, role-gated event and operator management, and marketplace-only wallet transfers are implemented.
- Phase 2 (ResaleMarketplace): **green**. Non-escrow listing, cap enforcement, cancellation, resale, organiser commission, pull payments, and reentrancy protection are implemented, including a 256-run fuzz test and malicious receiver coverage.
- Phase 3 (redemption/interface freeze): **green**. EIP-712 verification and redemption, per-signer nonce tracking, redemption transfer locks, negative cases, gas snapshot, interface docs, and ABI exports are complete. `forge build` passes; `forge test` passes 24 tests; coverage summary reports 85.11% TicketNFT lines and 95.83% ResaleMarketplace lines (88.82% summary total; scripts excluded).
- Phase 4 (local deploy/seed helpers): **green**. Deploy and Anvil-only seed scripts, role mapping, local setup docs, dev commands, deployment JSON/TypeScript, and ABI copying are complete. End-to-end run on chain 31337 seeded two events, six purchases, one completed resale, two active listings, and three redemptions. Cast calls confirmed both event stats, ownership/status, pending organiser withdrawals, and a fresh `verifyTicket` status of `VALID`.

## Frozen contract interface

See [docs/INTERFACE.md](docs/INTERFACE.md) for complete function lists, inherited interfaces, events, errors, roles, and QR typed-data schema. ABI exports are in `web/abi/`. `TicketNFT` includes `redeem` and `verifyTicket`; `ResaleMarketplace` rejects resale of redeemed tickets.

## QR typed-data schema

EIP-712 domain: name `Afterglow Fest Ticket`, version `1`, standard domain fields `name`, `version`, `chainId`, `verifyingContract`. Struct: `Ticket(uint256 eventId,uint256 tokenId,uint64 expiry,bytes32 nonce)`. Typehash: `0xe2a665099a6d088f66d82d448e1e06dccad6f8a50742b327acedca559d15c7c3`. The current ticket owner signs; redeeming marks the ticket permanently redeemed and consumes the signer nonce. A valid QR screenshot remains usable until expiry or first redemption.

## Deployments

- Local Anvil, chain ID `31337`, deploy block `1`:
  - TicketNFT: `0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9`
  - ResaleMarketplace: `0x5FC8d32690cc91D4c39d9d3abcBD16989F875707`
- Sepolia: none.

## Pending work

- Phases 5–12 remain pending. Wait for the user's `continue` before starting Phase 5.

## Known environment notes

- Foundry is installed at `$HOME/.foundry/bin`, which this shell does not add to `PATH` by default. `scripts/dev.sh` adds it automatically.
- The local Anvil deployment uses public deterministic test keys only. Never reuse those keys on Sepolia.

## Decision log

- Use Solidity 0.8.24, Node 20, Next.js App Router, Tailwind 4, and wagmi/viem; pin web dependencies in `web/package.json`.
- Pin OpenZeppelin Contracts v5.7.0 for the Solidity 0.8.24 project.
- Keep frontend builds runnable from `web/` and contract commands from `contracts/`.
- Use owner-signed EIP-712 tickets scoped to chain and contract; redeemed state is primary replay protection, with expiry and nonces as additional layers.
- Keep resale non-escrow with pull payments and enforce organizer commission during settlement.
- Keep seeding restricted to chain 31337; deployments use environment-provided keys and generated local address files.
