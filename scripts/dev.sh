#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTRACTS_DIR="$ROOT_DIR/contracts"
export PATH="${HOME}/.foundry/bin:${PATH}"

case "${1:-help}" in
  anvil)
    anvil --host 0.0.0.0 --chain-id 31337
    ;;
  build)
    cd "$CONTRACTS_DIR"
    forge build
    ;;
  test)
    cd "$CONTRACTS_DIR"
    forge test
    ;;
  deploy)
    cd "$CONTRACTS_DIR"
    target_rpc="${RPC_URL:-http://127.0.0.1:8545}"
    chain_id="$(cast chain-id --rpc-url "$target_rpc")"
    if [[ "$chain_id" == 31337 ]]; then
      export GATE_OPERATOR_ADDRESS="${GATE_OPERATOR_ADDRESS:-0x70997970C51812dc3A010C7d01b50e0d17dc79C8}"
      export NETWORK_NAME="anvil"
      forge script script/Deploy.s.sol --rpc-url "$target_rpc" --broadcast
    else
      : "${FOUNDRY_ACCOUNT:?Set FOUNDRY_ACCOUNT to a Foundry keystore name for non-Anvil deployment}"
      : "${ORGANISER_ADDRESS:?Set ORGANISER_ADDRESS to the keystore wallet address}"
      : "${GATE_OPERATOR_ADDRESS:?Set GATE_OPERATOR_ADDRESS to the gate wallet address}"
      export NETWORK_NAME="${NETWORK_NAME:-sepolia}"
      forge script script/Deploy.s.sol --rpc-url "$target_rpc" --account "$FOUNDRY_ACCOUNT" --broadcast
    fi
    ;;
  seed)
    cd "$CONTRACTS_DIR"
    target_rpc="${RPC_URL:-http://127.0.0.1:8545}"
    [[ "$(cast chain-id --rpc-url "$target_rpc")" == 31337 ]] || { echo "Seed is Anvil-only (chain ID 31337)." >&2; exit 1; }
    forge script script/Seed.s.sol --rpc-url "$target_rpc" --broadcast
    ;;
  check)
    cd "$CONTRACTS_DIR"
    forge script script/Check.s.sol --rpc-url "${RPC_URL:-http://127.0.0.1:8545}"
    ;;
  abi)
    cd "$CONTRACTS_DIR"
    forge build
    mkdir -p "$ROOT_DIR/web/abi"
    node -e 'const fs=require("fs"); for(const [src,dst] of [["out/TicketNFT.sol/TicketNFT.json","../web/abi/TicketNFT.json"],["out/ResaleMarketplace.sol/ResaleMarketplace.json","../web/abi/ResaleMarketplace.json"]]) fs.writeFileSync(dst, JSON.stringify(JSON.parse(fs.readFileSync(src)).abi,null,2)+"\n")'
    ;;
  all)
    "$ROOT_DIR/scripts/dev.sh" deploy
    "$ROOT_DIR/scripts/dev.sh" seed
    "$ROOT_DIR/scripts/dev.sh" abi
    ;;
  help|*)
    echo "Usage: scripts/dev.sh {anvil|build|test|deploy|seed|check|abi|all}"
    ;;
esac

