# Afterglow — NFT College Fest Ticketing

Academic prototype for event tickets represented as ERC-721 tokens, controlled marketplace resale, and QR-based gate check-in. Intended for local Anvil and Sepolia testnet only; never use real money.

## Project status

Phases 0–4 are complete: the event ticket and resale contracts, EIP-712 redemption, frozen interface, and local Anvil deploy/seed workflow. See [PROJECT_STATE.md](PROJECT_STATE.md) for verified status and pending work.

## Structure

- `contracts/` — Foundry Solidity contracts, tests, and scripts.
- `web/` — Next.js frontend.
- `docs/` — setup, learning notes, and project documentation.
- `scripts/` — local development helpers.

Start with [docs/SETUP.md](docs/SETUP.md). Do not treat this prototype as audited production software.

