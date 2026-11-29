#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTRACTS_DIR="$ROOT_DIR/contracts"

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
    forge script script/Deploy.s.sol --rpc-url "${RPC_URL:-http://127.0.0.1:8545}" --broadcast
    ;;
  seed)
    cd "$CONTRACTS_DIR"
    forge script script/Seed.s.sol --rpc-url "${RPC_URL:-http://127.0.0.1:8545}" --broadcast
    ;;
  copy-abi)
    mkdir -p "$ROOT_DIR/web/abi"
    cp "$CONTRACTS_DIR/out/TicketNFT.sol/TicketNFT.json" "$ROOT_DIR/web/abi/TicketNFT.json"
    cp "$CONTRACTS_DIR/out/ResaleMarketplace.sol/ResaleMarketplace.json" "$ROOT_DIR/web/abi/ResaleMarketplace.json"
    ;;
  help|*)
    echo "Usage: scripts/dev.sh {anvil|build|test|deploy|seed|copy-abi}"
    ;;
esac

