# Learning Notes

## Phase 0 — Project scaffold

We created a separate `contracts/` Foundry project and `web/` Next.js App Router project, along with setup and environment templates. The web app uses a small starter page so we can verify its build before adding wallet and contract behavior. Foundry is configured for Solidity 0.8.24 and OpenZeppelin Contracts 5. The `.env.example` files show expected local settings; real secrets belong in ignored `.env` files and never in browser-visible `NEXT_PUBLIC_` variables.

Environment verification found Ubuntu 22.04.5, Node 20.20.2, and Git 2.34.1; Foundry is not installed. The workspace has no usable Git repository metadata. Dependency installation and lockfile generation could not be completed because npm registry access stalled even when an approved network-enabled attempt was made. Therefore Phase 0 cannot be marked green yet: neither the Foundry build nor Next.js build has run.

