# Setup

## Requirements

- Ubuntu 22.04 VM with Node.js 20.9+ and npm.
- Foundry (`forge`, `cast`, `anvil`) installed using the official Foundry installation instructions.
- Browser and MetaMask on the Windows host.

The project pins the frontend package versions in `web/package.json` and uses Solidity 0.8.24 in `contracts/foundry.toml`.

## Install dependencies

From the VM:

```bash
cd web && npm ci
cd ../contracts && forge install OpenZeppelin/openzeppelin-contracts --no-commit
```

The Solidity dependency should be pinned to an audited OpenZeppelin Contracts 5.x release before deployment.

## Run local demo

Keep the Anvil terminal running:

```bash
cd contracts
anvil --host 0.0.0.0 --chain-id 31337
```

Use a second terminal to deploy and seed once those scripts are implemented:

```bash
cd contracts
cp .env.example .env
../scripts/dev.sh deploy
../scripts/dev.sh seed
```

Start the web app:

```bash
cd web
npm run dev
```

## Windows host and VM networking

Forward VM TCP ports **8545** (Anvil JSON-RPC) and **3000** (Next.js) to the Windows host. In the browser open `http://localhost:3000`; configure MetaMask with RPC `http://127.0.0.1:8545` and chain ID `31337`. The prompt's host-only `127.0.0.1` bind is correct when port forwarding maps it to the VM listener. The VM processes listen on `0.0.0.0` so the host can reach them through the forward.

Camera access is generally restricted to HTTPS or localhost. Use localhost during local demos; phone camera testing on a LAN deployment needs HTTPS.

## Secrets

Copy `.env.example` to `.env` for local private settings. Anvil keys are local-only. Never use real funds or expose private keys in `NEXT_PUBLIC_` variables, source code, screenshots, or commits.

