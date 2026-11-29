# Redemption threat notes

The gate operator checks an EIP-712 signature from the current ticket owner. The signed event, token, expiry, and nonce are checked against chain state. A signature from a previous owner fails after resale because recovery must match the current owner.

The redeemed flag is the primary replay protection: redemption sets it once, and all later attempts fail. Expiry and per-signer nonce tracking provide extra layers. The contract cannot prevent someone photographing or copying a QR code. A screenshot of a valid QR still works inside its expiry window until the first successful redemption. Gate staff should redeem online at entry and treat chain state as authoritative.

Gate operator access is privileged. Organisers can revoke an operator, and revoked addresses cannot call `redeem`. The scanner can call `verifyTicket` before submitting redemption, but that result is only a point-in-time pre-check; the on-chain `redeem` transaction is authoritative.
