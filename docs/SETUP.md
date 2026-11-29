# Setup

## Requirements

- Ubuntu 22.04 VM with Node.js 20.9+ and npm.
- Foundry 1.10.1 (`forge`, `cast`, `anvil`) installed using the official Foundry installation instructions. Ensure `$HOME/.foundry/bin` is on `PATH` in your shell.
- Browser and MetaMask on the Windows host.

The project pins the frontend package versions in `web/package.json` and uses Solidity 0.8.24 in `contracts/foundry.toml`.

## Install dependencies

From the VM:

```bash
cd web && npm ci
cd ../contracts && forge install OpenZeppelin/openzeppelin-contracts@v5.7.0 --no-commit
```

OpenZeppelin Contracts is pinned to the v5.7.0 release in `contracts/foundry.lock`; `foundry.toml` defines the remappings. `forge install` may pull OpenZeppelin's nested test-only submodules as part of its repository checkout.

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


## Local Anvil contracts

Run these commands in the VM terminal from the repository root. Keep the Anvil terminal open while deploying, seeding, and using the web app:

```bash
scripts/dev.sh anvil
```

In a second VM terminal:

```bash
cd /home/akash/PBL
export PATH="$HOME/.foundry/bin:$PATH"
export PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
export ORGANISER_ADDRESS=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
export GATE_OPERATOR_ADDRESS=0x70997970C51812dc3A010C7d01b50e0d17dc79C8
scripts/dev.sh all
```

The `all` command deploys, seeds, and exports ABIs. To perform the steps separately, use `scripts/dev.sh deploy`, then `scripts/dev.sh seed`, then `scripts/dev.sh abi`; run `scripts/dev.sh check` to print seeded event counts, listings, balances, and a signed-ticket verification. The Anvil RPC uses port **8545**; Next.js uses port **3000**. Forward both ports from the VM to the host as needed. Add a MetaMask local network with RPC URL `http://127.0.0.1:8545` and chain ID `31337`.

### Local role map

- Anvil account 0: admin and organiser
- Anvil account 1: gate operator
- Anvil accounts 2–4: attendees

Anvil's deterministic keys are public test keys. Use them only on a disposable local chain. Never reuse them on Sepolia or any network holding real assets.

`contracts/.env.example` lists deploy-time variable names. For Sepolia, provide a real deployer key through a local ignored `.env` or secure keystore, set `ORGANISER_ADDRESS`, `GATE_OPERATOR_ADDRESS`, `GATE_OPERATOR_PRIVATE_KEY` only if required, and `NETWORK_NAME=sepolia`; never put secrets in frontend variables. Seed is intentionally guarded to chain ID 31337.
