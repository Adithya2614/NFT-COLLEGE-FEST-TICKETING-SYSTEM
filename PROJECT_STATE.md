# Project State

## Completed phases

- Phase 0 (scaffold): initial `contracts/`, `web/`, and `docs/` structure; Foundry config; Next.js app scaffold; environment examples; setup notes. **Not green:** build verification is blocked by missing Foundry and unavailable npm registry access.

## Contract interface

Not implemented yet. See the master build prompt for the target specification.

## QR typed-data schema

Not implemented yet. Planned fields: `eventId`, `tokenId`, `expiry`, `nonce`, signed by the ticket owner using the TicketNFT EIP-712 domain.

## Deployments

- Local Anvil: none
- Sepolia: none

## Pending work

- Install Foundry and pinned web dependencies, generate `web/package-lock.json`, verify Phase 0 builds.
- Phases 1–12 remain pending.

## Known environment issues

- `forge` is not installed in this Ubuntu VM.
- Workspace has no usable Git repository metadata (`git status` reports not a repository).
- npm registry access stalled during lockfile generation, including an approved network-enabled attempt; no dependency lockfile or build output exists.

## Decision log

- Use Solidity 0.8.24, Node 20, Next.js App Router, Tailwind 4, and wagmi/viem; pin web dependencies in `web/package.json`.
- Keep frontend build runnable from `web/` and contract commands from `contracts/`.

