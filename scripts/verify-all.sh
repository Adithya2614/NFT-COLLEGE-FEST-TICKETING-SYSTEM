#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTRACTS_DIR="$ROOT_DIR/contracts"
WEB_DIR="$ROOT_DIR/web"
export PATH="${HOME}/.foundry/bin:${PATH}"
SUMMARY_FILE="$(mktemp)"
STEP_LOG="$(mktemp)"
ANVIL_PID=""
WEB_PID=""
PORT=""
cleanup() {
  [[ -z "$WEB_PID" ]] || kill "$WEB_PID" 2>/dev/null || true
  [[ -z "$ANVIL_PID" ]] || kill "$ANVIL_PID" 2>/dev/null || true
  [[ -z "$PORT" ]] || rm -f "/tmp/pbl-anvil-$PORT.log" "/tmp/pbl-next-$PORT.log"
  rm -f "$SUMMARY_FILE"
  rm -f "$STEP_LOG"
}
trap cleanup EXIT

step() {
  local label="$1"; shift
  printf 'RUN  %s\n' "$label"
  if "$@" >"$STEP_LOG" 2>&1; then
    printf 'PASS %s\n' "$label"
    case "$label" in
      'forge test (counts shown by forge)') rg '^Ran [0-9]+ test suites? in|^Suite result:' "$STEP_LOG" | tail -n 6 || true ;;
      'forge coverage summary') tail -n 18 "$STEP_LOG" ;;
      'web unit tests (counts shown by Vitest)') tail -n 8 "$STEP_LOG" ;;
      'route HTTP smoke') rg '^PASS route ' "$STEP_LOG" ;;
      'local deploy, seed, check, and e2e') rg '^(PASS|FAIL|All Phase)' "$STEP_LOG" || true ;;
      *) tail -n 4 "$STEP_LOG" ;;
    esac
    printf 'PASS %s\n' "$label" >> "$SUMMARY_FILE"
  else
    local code=$?
    printf 'FAIL %s (exit %s)\n' "$label" "$code"
    tail -n 60 "$STEP_LOG"
    printf 'FAIL %s (exit %s)\n' "$label" "$code" >> "$SUMMARY_FILE"
    return "$code"
  fi
}

abi_sync() {
  cd "$CONTRACTS_DIR"
  forge build >/dev/null
  node <<'NODE'
const fs = require('node:fs');
for (const [artifact, abiPath] of [
  ['out/TicketNFT.sol/TicketNFT.json', '../web/abi/TicketNFT.json'],
  ['out/ResaleMarketplace.sol/ResaleMarketplace.json', '../web/abi/ResaleMarketplace.json'],
]) {
  const expected = JSON.stringify(JSON.parse(fs.readFileSync(artifact, 'utf8')).abi, null, 2) + '\n';
  const actual = fs.readFileSync(abiPath, 'utf8');
  if (actual !== expected) throw new Error(`${abiPath} differs from compiled ABI`);
}
NODE
  test -f "$WEB_DIR/src/contracts/deployments/anvil.json"
}

start_anvil() {
  PORT="$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')"
  anvil --host 127.0.0.1 --port "$PORT" --chain-id 31337 >"/tmp/pbl-anvil-$PORT.log" 2>&1 &
  ANVIL_PID=$!
  for _ in $(seq 1 50); do
    if cast chain-id --rpc-url "http://127.0.0.1:$PORT" >/dev/null 2>&1; then return 0; fi
    sleep 0.2
  done
  cat "/tmp/pbl-anvil-$PORT.log"
  return 1
}

local_deploy_and_e2e() {
  export RPC_URL="http://127.0.0.1:$PORT"
  "$ROOT_DIR/scripts/dev.sh" all
  "$ROOT_DIR/scripts/dev.sh" check
  (cd "$WEB_DIR" && npm run e2e:local)
  (cd "$WEB_DIR" && npm run e2e:dashboard)
}

optional_browser_smoke() {
  cd "$WEB_DIR"
  if ! node -e 'require.resolve("@playwright/test")' >/dev/null 2>&1; then
    echo "SKIP Playwright browser smoke: @playwright/test is not installed (install and lockfile update blocked by registry DNS and read-only npm cache)."
    return 0
  fi
  if ! npx playwright install --list 2>/dev/null | rg -q 'chromium'; then
    echo "SKIP Playwright browser smoke: Chromium is not installed."
    return 0
  fi
  npm run test:browser
}

route_smoke() {
  cd "$WEB_DIR"
  npm run dev -- --hostname 127.0.0.1 --port "$((PORT + 1))" >"/tmp/pbl-next-$PORT.log" 2>&1 &
  WEB_PID=$!
  local base="http://127.0.0.1:$((PORT + 1))"
  for _ in $(seq 1 100); do
    if curl -fsS "$base/" >/dev/null 2>&1; then break; fi
    sleep 0.3
  done
  for route in / /events/1 /tickets /tickets/1 /tickets/1/qr /marketplace /scanner /dashboard; do
    local body code
    body="$(mktemp)"
    code="$(curl -sS -o "$body" -w '%{http_code}' "$base$route")" || { cat "$body"; rm -f "$body"; return 1; }
    if [[ "$code" != 200 ]] || rg -qi 'Application error|\bat\s+[^<]*\([^)]*:\d+:\d+\)' "$body"; then
      printf 'FAIL route %s HTTP %s\n' "$route" "$code"
      cat "$body"
      rm -f "$body"
      return 1
    fi
    printf 'PASS route %s HTTP %s\n' "$route" "$code"
    rm -f "$body"
  done
  kill "$WEB_PID" 2>/dev/null || true
  wait "$WEB_PID" 2>/dev/null || true
  WEB_PID=""
}

secrets() {
  if git -C "$ROOT_DIR" ls-files | rg '(^|/)\.env([^/]*$|/)'; then
    local bad
    bad="$(git -C "$ROOT_DIR" ls-files | rg '(^|/)\.env([^/]*$|/)' | rg -v '(^|/)\.env\.example$' || true)"
    [[ -z "$bad" ]] || { printf '%s\n' "$bad"; return 1; }
  fi
  if rg -n --hidden --glob '!node_modules/**' --glob '!**/.next/**' --glob '!**/.git/**' \
    --glob '!scripts/e2e-local.ts' --glob '!scripts/make-qr-payload.ts' \
    '(PRIVATE_KEY|privateKey|mnemonic|seedPhrase)[^\n]{0,80}0x[0-9a-fA-F]{64}' "$WEB_DIR"; then
    return 1
  fi
  if [[ -d "$WEB_DIR/.next" ]] && rg -n --glob '!**/*.map' '(PRIVATE_KEY|privateKey|mnemonic|seedPhrase)[^\n]{0,80}0x[0-9a-fA-F]{64}' "$WEB_DIR/.next"; then return 1; fi
}

echo '=== verify-all regression gate ==='
step 'forge build' bash -lc "cd '$CONTRACTS_DIR' && forge build"
step 'forge test (counts shown by forge)' bash -lc "cd '$CONTRACTS_DIR' && forge test"
step 'forge coverage summary' bash -lc "cd '$CONTRACTS_DIR' && forge coverage --report summary"
step 'ABI sync and active Anvil deployment file' abi_sync
step 'web lint' bash -lc "cd '$WEB_DIR' && npm run lint"
step 'web production build' bash -lc "cd '$WEB_DIR' && npm run build -- --webpack"
step 'web unit tests (counts shown by Vitest)' bash -lc "cd '$WEB_DIR' && npm run test:unit"
step 'start Anvil on free port' start_anvil
step 'local deploy, seed, check, and e2e' local_deploy_and_e2e
step 'route HTTP smoke' route_smoke
step 'secret scan' secrets
step 'optional Playwright browser smoke' optional_browser_smoke

echo '=== verify-all summary ==='
cat "$SUMMARY_FILE"
