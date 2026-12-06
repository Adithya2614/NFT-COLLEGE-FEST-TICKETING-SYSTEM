# Contract security review (Phase 10)

## Scope and method

Reviewed `TicketNFT.sol` and `ResaleMarketplace.sol` against [THREAT_MODEL.md](THREAT_MODEL.md) and the frozen interface in [INTERFACE.md](INTERFACE.md). The review covered every external ETH transfer path, transfer restrictions, listing state, EIP-712 domain/replay behavior, access-control checks, boundary values, and commission accounting. Tests were run with Foundry; the commission split property is fuzzed for 256 cases per run.

## Checks and results

- Ticket sale and resale withdrawals zero the pending balance before making the external ETH call and are protected by `nonReentrant`; failed transfers revert and restore the prior state. Existing and added tests cover zero withdrawal and reentrant resale callbacks. A malicious receiver cannot reenter ticket purchase during safe mint.
- Resale settlement clears the listing and credits pull-payment balances before the ERC-721 safe-transfer callback. The reentrant buyer test confirms a nested purchase is rejected.
- Redemption marks the ticket redeemed, consumes the signer nonce, and increments event redemption state. Duplicate redemption is rejected. A revoked gate operator cannot call `redeem`.
- Existing listing state cannot be used after redemption. Revoked token approval makes a listing unbuyable. Direct transfers remain disabled even when `approve` or `setApprovalForAll` is set.
- EIP-712 signatures are bound to chain ID and verifying contract. Tests reject a signature in another chain context and another contract. The contract can return a non-VALID status such as NOT_OWNER before INVALID_SIGNATURE for a cross-domain digest; the security assertion is that it cannot be redeemed as VALID.
- Zero-price primary sales are supported. Zero supply is rejected. Price zero is rejected for resale. A resale cap below 100% is accepted by contract design; values are bounded by the `uint16` parameter and compared against the configured basis-point cap.
- Commission split property: seller proceeds plus organiser commission equal the sale price across the fuzzed range; commission uses integer division and therefore rounds down.

## Findings and known limits

- No confirmed contract vulnerability was found in this pass. The expanded Foundry suite passes 38 tests (including two ETH-withdrawal reentrancy probes) plus the 256-run commission fuzz case. The tests do not prove absence of all Solidity/EVM vulnerabilities.
- A QR screenshot remains usable until expiry or the first successful redemption. The redeemed flag is the primary replay protection; expiry and per-signer nonce use add checks but do not prevent copying before redemption.
- A gate operator's `hasRole` state can change between an off-chain pre-check and transaction inclusion. On-chain access control is authoritative and rejects an operator revoked before execution.
- A public RPC may omit or throttle historical logs. The frontend retries with smaller block ranges and polls, but a persistently failing provider still prevents a complete dashboard view.
- ERC-2981 reports royalty information; the custom marketplace commission is enforced by `ResaleMarketplace`, not by ERC-2981-aware third-party marketplaces.
- The review did not obtain or run Slither: the environment has no registry DNS (`EAI_AGAIN`), so installing `slither-analyzer` was unavailable. No static-analysis findings are claimed.
- Playwright is declared at pinned version `1.56.1`, with browser smoke tests prepared, but npm registry DNS failed (`EAI_AGAIN`) before the lockfile could be updated or the package/browser installed. The optional verify step reports a skip in this environment. Run `npm install` and `npx playwright install chromium` in a networked environment before treating browser automation as executed.
