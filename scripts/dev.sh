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
    forge script script/Deploy.s.sol --rpc-url "${RPC_URL:-http://127.0.0.1:8545}" --broadcast
    ;;
  seed)
    cd "$CONTRACTS_DIR"
    forge script script/Seed.s.sol --rpc-url "${RPC_URL:-http://127.0.0.1:8545}" --broadcast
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

