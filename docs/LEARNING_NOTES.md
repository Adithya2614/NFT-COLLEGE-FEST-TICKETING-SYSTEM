# Learning Notes

## Phase 0 — Project scaffold

We created a separate `contracts/` Foundry project and `web/` Next.js App Router project, along with setup and environment templates. The web app uses a small starter page so we can verify its build before adding wallet and contract behavior. Foundry is configured for Solidity 0.8.24 and OpenZeppelin Contracts 5. The `.env.example` files show expected local settings; real secrets belong in ignored `.env` files and never in browser-visible `NEXT_PUBLIC_` variables.

Environment verification initially found Ubuntu 22.04.5, Node 20.20.2, and Git 2.34.1; Foundry and registry access were unavailable at that point. They were later resolved. Foundry 1.10.1 is installed, and the Git repository already has a Phase 0 scaffold commit (`ad32b90`).

Phase 0 verification: `forge build` succeeded with Solidity 0.8.24, and `npm run build` completed successfully on Next.js 16.2.0, including TypeScript checking and static page generation. OpenZeppelin Contracts v5.7.0 is installed as a pinned Foundry dependency.

## Phase 1 — TicketNFT

We added the event and ticket contract. Organisers configure a ticket price, supply, sales deadline, resale cap, commission, and organiser address. Each purchase checks the rules, mints a unique ERC-721, and credits sale funds to a withdrawable balance. Wallet transfers are restricted so tickets can only change hands through the designated marketplace. A small per-wallet purchase limit helps keep the first allocation fair. Tests cover event setup, access control, payment validation, deadline, supply, ownership, transfer limits, and withdrawals.

## Phase 2 — Controlled resale

We added a non-escrow marketplace: the ticket stays with the seller while listed, and the seller approves the marketplace to transfer it after a valid sale. The marketplace checks ownership, approval, redemption status, resale cap, and exact payment; then it pays the seller's share and credits the organiser commission as pull payments. ERC-2981 exposes the royalty signal to compatible software; the marketplace code is what enforces the commission. Tests cover listing, cancellation, invalid payments, the cap, the commission split (including 256 fuzz inputs), withdrawals, and an attempted reentrant buy from a malicious receiver.

The current 18 Foundry tests pass. `forge coverage` reports 70.83% line coverage for `TicketNFT.sol` and 95.83% for `ResaleMarketplace.sol`; branch coverage is still low because many authorization and edge branches remain to be exercised during redemption and integration work.


## Phase 3 — Typed QR redemption

EIP-712 signs structured fields instead of an ambiguous string. The wallet signs the event ID, token ID, expiry, and nonce under a domain that includes this contract and chain. The scanner can pre-check the signature with `verifyTicket`; the gate operator then submits `redeem`. The redeemed flag is the main replay guard. Expiry and the per-signer nonce add more checks. They do not prevent copying a QR: a screenshot can still be used before expiry until the first redemption lands on chain.

## Phase 4 — Deployment and seed data

A deployment script reads keys and addresses from environment variables, deploys both contracts, wires the marketplace, grants the gate role, and writes deployment addresses for the frontend. Keeping deployment code repeatable reduces manual address mistakes. The local seed script uses Anvil's public deterministic accounts to create two events, purchases, listings, a resale, and signed redemptions. Its chain ID guard prevents accidentally broadcasting demo activity to another network. The seeded JSON and ABI files let the app connect to the local contracts consistently.

## Phase 5 — Frontend foundation

Wagmi provides React hooks and wallet state around Viem clients. The app uses an injected MetaMask connector and a shared config for Anvil and Sepolia. In Next.js App Router, wallet state starts client-side; wagmi's SSR mode avoids markup mismatches, and cookie storage lets the server hydrate the same connection state. TanStack Query gives contract reads a cache and refresh lifecycle. Viem reads are free `eth_call`s; writes ask the connected wallet to sign and submit a transaction, then the app waits for its receipt before showing confirmation.

The `useTx` hook makes that lifecycle visible as idle, signing, pending, confirmed, or failed. ABI custom errors are decoded into short user messages. Deployment addresses and block numbers are loaded from per-network JSON, and all browser-facing network configuration comes from public environment variables; private keys never belong in the web app.

Current API references checked for this phase: [Next.js Turbopack configuration](https://nextjs.org/docs/app/api-reference/config/next-config-js/turbopack), [wagmi SSR guide](https://wagmi.sh/react/guides/ssr), [wagmi createConfig](https://wagmi.sh/react/api/createConfig), [injected connector](https://wagmi.sh/react/api/connectors/injected), and [Viem readContract](https://viem.sh/docs/contract/readContract).

## Phase 6 — Attendee pages

The events page reads event IDs and event structs from the TicketNFT contract, then presents the sale count as a progress bar and derives the On sale, Sold out, or Closed state. An event page checks the connected wallet's purchase count before enabling Buy, sends the contract's exact price, waits for a receipt, and reads the minted token ID from the purchase event. Query invalidation refreshes the event and the wallet's ticket list after settlement.

The ticket list uses ERC-721 enumeration for the connected address and consults the marketplace listing getter to distinguish a listed pass from a valid unlisted pass. Ticket details read the current owner and redemption flag directly from chain. The resale and QR actions remain disabled placeholders until their later phases. See [docs/E2E_CHECKLIST.md](E2E_CHECKLIST.md) for manual MetaMask checks.
