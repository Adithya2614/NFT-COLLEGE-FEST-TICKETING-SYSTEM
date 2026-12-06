# Project State

## Completed phases

- Phase 0 (scaffold): **green**. Foundry 1.10.1 is installed; Solidity 0.8.24 is selected; OpenZeppelin Contracts v5.7.0 is pinned; Next.js production build passes. Scaffold commit: `ad32b90` (`Phase 0 scaffold`).
- Phase 1 (TicketNFT): **green**. Event creation, paid minting, max supply and per-wallet limits, pull-payment proceeds, role-gated event and operator management, and marketplace-only wallet transfers are implemented.
- Phase 2 (ResaleMarketplace): **green**. Non-escrow listing, cap enforcement, cancellation, resale, organiser commission, pull payments, and reentrancy protection are implemented, including a 256-run fuzz test and malicious receiver coverage.
- Phase 3 (redemption/interface freeze): **green**. EIP-712 verification and redemption, per-signer nonce tracking, redemption transfer locks, negative cases, gas snapshot, interface docs, and ABI exports are complete. `forge build` passes; `forge test` passes 31 tests; coverage summary reports 97.87% TicketNFT lines and 95.83% ResaleMarketplace lines (96.25% summary total; scripts excluded).
- Phase 4 (local deploy/seed helpers): **green**. Deploy and Anvil-only seed scripts, role mapping, local setup docs, dev commands, deployment JSON/TypeScript, and ABI copying are complete. End-to-end run on chain 31337 seeded two events, six purchases, one completed resale, two active listings, and three redemptions. Cast calls confirmed both event stats, ownership/status, pending organiser withdrawals, and a fresh `verifyTicket` status of `VALID`.

- Phase 5 (frontend foundation): **green**. Added Next.js 16 Turbopack root configuration, wagmi 2 SSR cookie persistence with MetaMask injected connector, Anvil/Sepolia RPC configuration, deployment/ABI types, contract hooks, transaction status and error mapping, shared festival UI, and responsive navigation. `npm run lint` and `npm run build` both pass.

- Phase 6 (attendee pages): **green**. Added contract-backed event discovery and detail/buy pages, wallet ticket enumeration and detail views, and ticket status/listing checks. With Anvil deployed and seeded, `curl` returned HTTP 200 for `/`, `/events/1`, `/tickets`, and `/tickets/1`; Next.js dev logs showed all four requests without server errors.

- Phase 7 (marketplace UI): **green**. Added `/marketplace`, `/tickets/[id]/list`, real Listed-event history with bounded log scans and live stale-listing checks, approval/list/cancel flows, resale and primary earnings withdrawals, and the guarded `scripts/e2e-local.ts`. `npm run lint`, `npm run build`, and the Phase 7 local e2e all passed. The e2e verified an exact-cap listing, second-account resale, 0.0555 ETH seller proceeds, 0.0045 ETH organiser commission, seller withdrawal, and above-cap rejection. Commit: `5c689a9` (`Phase 7: marketplace UI`).

- Phase 8 (QR and scanner): **green**. Added owner-only `/tickets/[id]/qr`, manual EIP-712 signing/refresh and expiry display, a compact payload codec with five Vitest cases, and role-gated `/scanner` with camera, paste, and image upload paths, all seven contract statuses, redemption confirmation, counters, and recent history. Added the chain-31337-only `scripts/make-qr-payload.ts`. Lint, production build, all five unit tests, the combined local e2e, and the standalone payload utility passed. The e2e proved `VALID`, gate redemption, duplicate and expired rejection, and rejection of a signature made by another account. MetaMask prompts and physical camera behavior remain manual browser checks in [docs/E2E_CHECKLIST.md](docs/E2E_CHECKLIST.md).

## Frozen contract interface

See [docs/INTERFACE.md](docs/INTERFACE.md) for complete function lists, inherited interfaces, events, errors, roles, and QR typed-data schema. ABI exports are in `web/abi/`. `TicketNFT` includes `redeem` and `verifyTicket`; `ResaleMarketplace` rejects resale of redeemed tickets.

## QR typed-data schema

EIP-712 domain: name `Afterglow Fest Ticket`, version `1`, standard domain fields `name`, `version`, `chainId`, `verifyingContract`. Struct: `Ticket(uint256 eventId,uint256 tokenId,uint64 expiry,bytes32 nonce)`. Typehash: `0xe2a665099a6d088f66d82d448e1e06dccad6f8a50742b327acedca559d15c7c3`. The current ticket owner signs; redeeming marks the ticket permanently redeemed and consumes the signer nonce. A valid QR screenshot remains usable until expiry or first redemption.

## Deployments

- Local Anvil, chain ID `31337`, deploy block `1`:
  - TicketNFT: `0x5FbDB2315678afecb367f032d93F642f64180aa3`
  - ResaleMarketplace: `0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512`
- Sepolia: none.

## Phase 9 — Organiser dashboard

- Added organiser-only `/dashboard` with wallet/network/role states, event selector, six KPIs, event creation and listing, daily primary revenue, resale history, check-in feed with Sepolia explorer links, gate operator management, ticket lookup, withdrawals, retry and refresh states.
- Dashboard data comes from contract reads and deployment-block logs. Log ranges start at 2,000 blocks, shrink on RPC rejection, and recover gradually after successful smaller requests. TanStack Query refreshes every 10 seconds and viem watches contract events.
- Added pure KPI aggregation and adaptive log fetching tests, plus `scripts/e2e-dashboard-data.ts` to compare the dashboard calculations against direct contract stats on seeded Anvil.
- Verification: `scripts/verify-all.sh` passed; 31 Foundry tests, 96.25% Solidity line coverage, 8 Vitest tests, dashboard KPI proof (sold 8, primary 0.28 ETH, resale 0.085 ETH, commission 0.007 ETH, checked in 4), all eight route smoke checks HTTP 200, and the secret scan.
- Git commit was unavailable in this environment because `.git/index` is read-only. Files remain reviewable and uncommitted.

## Pending work

- Phases 10–12 remain pending. Phase 11 ends at a manual Sepolia pause as specified.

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
- Keep browser wallet configuration in one wagmi module, use SSR cookie storage, and expose only public chain/RPC settings through `NEXT_PUBLIC_` variables.
